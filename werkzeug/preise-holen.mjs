// Holt die Ladepreise von den Seiten der Anbieter und schreibt sie in seite/preise.json.
// Läuft wöchentlich über .github/workflows/preise.yml. Von Hand: node werkzeug/preise-holen.mjs
// Grundsatz: Nur klar gelesene, plausible Preise übernehmen. Sonst bleibt der alte Preis stehen.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { offeneDaten } from './offene-daten.mjs';
import { suchen, senkungen, pruefen } from './aktionen.mjs';

const DATEI = fileURLToPath(new URL('../seite/preise.json', import.meta.url));
const zahl = s => Math.round(parseFloat(s.replace(',', '.')) * 100) / 100;
const cent = s => Math.round(parseFloat(s.replace(',', '.'))) / 100;
const EUR = '(\\d[,.]\\d{2})\\s*(?:€|Euro|EUR)';
const lies = (t, muster, um = zahl) => { const m = t.match(new RegExp(muster, 'i')); if (!m) throw new Error('nicht gefunden: ' + muster.slice(0, 60)); return um(m[1]) };
const ab = (t, wort) => { const i = t.search(new RegExp(wort, 'i')); if (i < 0) throw new Error('Abschnitt fehlt: ' + wort); return t.slice(i) };

// ziel: Pfad in preise.json. „karte:id/netz/art“, „karte:id/*/art“ (fremde Säulen) oder „betreiber:Name/art“
export const QUELLEN = [
  { name: 'Lidl Plus', url: 'https://www.lidl.de/c/e-ladesaeulen/s10007751', notiz: ['lidlplus', 'Kostenlos, mit Lidl Pay. Gilt an Lidl-Säulen und nur zu den Öffnungszeiten.'], lesen: t => {
    const a = ab(t, '(Discount-?preis|Kilowattstunde) mit Lidl Plus( beträgt)?:?\\s*AC:'), r = { 'karte:lidlplus/lidl/ac': lies(a, '\\bAC:\\s*' + EUR), 'karte:lidlplus/lidl/dc': lies(a, '\\bDC:\\s*' + EUR) };
    const b = a.search(/Ad-hoc-Preis/i); // seit Januar 2027 steht dort auch der Preis ohne App
    if (b > 0) { r['betreiber:Lidl/ac'] = lies(a.slice(b), '\\bAC:\\s*' + EUR); r['betreiber:Lidl/dc'] = lies(a.slice(b), '\\bDC:\\s*' + EUR) }
    return r;
  } },
  { name: 'Kaufland', url: 'https://filiale.kaufland.de/service/e-ladestationen.html', notiz: ['kauflandapp', 'Kostenlos, mit Kaufland Card und Kaufland Pay. Gilt an Kaufland-Säulen.'], lesen: t => {
    const a = ab(t, 'kostet der Ladevorgang mit der Kaufland-App'), b = ab(t, 'kostet der Ad-hoc-Ladevorgang');
    return { 'karte:kauflandapp/kaufland/ac': lies(a, '\\bAC:\\s*' + EUR), 'karte:kauflandapp/kaufland/dc': lies(a, '\\bDC:\\s*' + EUR), 'betreiber:Kaufland/ac': lies(b, '\\bAC:\\s*' + EUR), 'betreiber:Kaufland/dc': lies(b, '\\bDC:\\s*' + EUR) };
  } },
  { name: 'EWE Go', url: 'https://apps.apple.com/de/app/id1632031984', lesen: t => {
    const e = lies(t, EUR + '\\s*pro kWh an EWE Go'), f = lies(t, EUR + '\\s*pro kWh an Partner');
    return { 'karte:ewe/ewe/ac': e, 'karte:ewe/ewe/dc': e, 'karte:ewe/*/ac': f, 'karte:ewe/*/dc': f };
  } },
  { name: 'ADAC e-Charge', url: 'https://www.adac.de/rund-ums-fahrzeug/e-angebote/ladekarte/', lesen: t => {
    const e = lies(t, 'Aral pulse Ladestationen:?\\s*' + EUR), f = lies(t, 'andere Betreiber:?\\s*' + EUR);
    return { 'karte:adac/aral/ac': e, 'karte:adac/aral/dc': e, 'karte:adac/*/ac': f, 'karte:adac/*/dc': f };
  } },
  { name: 'LadeVerbundPlus', url: 'https://ladeverbundplus.de/laden/', lesen: t => {
    const c = (tarif, art, wo) => lies(t, tarif + '-Tarif ' + art + ' an ' + wo + '\\*?\\s*(\\d{2,3})\\s*ct', cent), im = 'LadeVerbundPlus Ladesäulen', aus = 'Ladesäulen außerhalb des LadeVerbundPlus';
    return { 'karte:lvp/lvp/ac': c('LadeVerbundPlus', 'AC', im), 'karte:lvp/lvp/dc': c('LadeVerbundPlus', 'DC', im), 'karte:lvp-p/lvp/ac': c('Partner', 'AC', im), 'karte:lvp-p/lvp/dc': c('Partner', 'DC', im), 'karte:lvp-p/*/ac': c('Partner', 'AC', aus), 'karte:lvp-p/*/dc': c('Partner', 'DC', aus) };
  } },
  { name: 'Stadtwerke München', url: 'https://www.swm.de/elektromobilitaet/oeffentliche-ladestationen/ladekarte-e-auto', lesen: t => {
    const r = {};
    for (const [id, tarif] of [['swm-f', 'Flex-Tarif'], ['swm-k', 'Komfort-Tarif']]) {
      const a = ab(ab(t, tarif + '\\s*\\d'), 'anderen Anbietern \\(Roaming\\)');
      r[`karte:${id}/*/ac`] = lies(a, 'AC \\(Normalladen\\)\\s*' + EUR); r[`karte:${id}/*/dc`] = lies(a, 'DC / HPC \\(Schnellladen\\)\\s*' + EUR);
    }
    return r;
  } },
];

export function alsText(html) {
  return html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;|\u00a0|&#8239;|\u202f/g, ' ').replace(/&euro;|&#8364;/g, '€').replace(/&auml;/g, 'ä').replace(/&ouml;/g, 'ö').replace(/&uuml;/g, 'ü').replace(/&szlig;/g, 'ß').replace(/&amp;/g, '&').replace(/&shy;|\u00ad/g, '').replace(/\s+/g, ' ');
}
// Manche Seiten legen ihren Text nur in Skripten ab: dann dort suchen
export const alsRohtext = html => alsText(html.replace(/<\/?script[^>]*>/gi, ' ').replace(/\\u003c/gi, '<').replace(/\\u003e/gi, '>').replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\n|\\t/g, ' ').replace(/\\"/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>'));

export function eintragen(P, werte, heute) {
  const log = [];
  for (const [pfad, neu] of Object.entries(werte)) {
    const [art, rest] = pfad.split(':'), t = rest.split('/'), typ = t.pop();
    let ort;
    if (art === 'betreiber') ort = P.betreiber[t[0]];
    else { const k = P.karten.find(k => k.id === t[0]); ort = k && (t[1] === '*' ? k.roam : k.nets[t[1]]) }
    if (!ort) { log.push(`${pfad}: Eintrag fehlt, übersprungen`); continue }
    const alt = ort[typ];
    if (!(neu >= .05 && neu <= 1.5)) { log.push(`${pfad}: ${neu} unplausibel, alter Preis bleibt`); continue }
    if (alt && Math.abs(neu - alt[1]) / alt[1] > .4) { log.push(`${pfad}: Sprung ${alt[1]} → ${neu} zu groß, alter Preis bleibt, bitte prüfen`); continue }
    if (alt && alt[0] === neu && alt[1] === neu) continue;
    ort[typ] = [neu, neu]; log.push(`${pfad}: ${alt ? alt.join('–') : 'leer'} → ${neu}`);
    if (art === 'betreiber') Object.assign(ort, { quelle: `Anbieterseite, ${heute.split('-').reverse().join('.')}`, sicher: 1, am: heute });
  }
  return log;
}

// Gemeldete Preise übernehmen. Fehlt plötzlich mehr als die Hälfte, bleibt der alte Stand.
export function gemeldet(P, neu, heute, dazu = []) {
  const n = g => Object.values(g || {}).filter(x => x.ac || x.dc).length, alt = n(P.gemeldet), jetzt = n(neu);
  if (!jetzt || jetzt < alt / 2) throw new Error(`nur ${jetzt} statt ${alt} Säulen mit Preis`);
  senkungen(P.gemeldet, neu, heute);
  P.gemeldet = Object.fromEntries(Object.entries(neu).sort(([a], [b]) => a.localeCompare(b)));
  P.neu = dazu.sort((a, b) => a.id.localeCompare(b.id));
  P.abruf['Betreiber-Meldungen'] = { ok: true, am: heute }; P.geprueft = heute; hinweise(P, heute);
  return `${jetzt} Säulen mit Preis`;
}

// Durchschnittspreis für Super E10 in Amberg, einmal am Tag, nur für den Vergleich bei Hybriden
export const SPRIT = 'https://www.benzinpreis-aktuell.de/e10preise-amberg-heute';
export function sprit(P, text, heute) {
  const m = text.match(/E10\b[^€]{0,80}?(?:⌀|Ø|&#8960;|durchschnittlich)\s*(\d)[,.](\d{2,3})\s*(?:Euro|€)[\s\S]{0,200}?Stand:?\s*(\d\d)\.(\d\d)\.(\d{4})/i);
  if (!m) throw new Error('Preis nicht gefunden');
  const e10 = +`${m[1]}.${m[2]}`, am = `${m[5]}-${m[4]}-${m[3]}`, alt = P.sprit;
  if (!(e10 >= 1 && e10 <= 3.5) || am > heute) throw new Error('kein brauchbarer Preis');
  if (alt && am < alt.am) return `E10 unverändert ${alt.e10} vom ${alt.am}`;
  if (alt && Math.abs(e10 / alt.e10 - 1) > .3) throw new Error(`Sprung von ${alt.e10} auf ${e10}`);
  P.sprit = { e10, am, quelle: 'benzinpreis-aktuell.de, Amberg' }; return `E10 ${e10} vom ${am}`;
}

// Temperatur für die nächsten Tage (Mittel von 7 bis 20 Uhr), damit auch ein ausgefallener Lauf nicht stört
export const WETTER = 'https://api.open-meteo.com/v1/forecast?latitude=49.54&longitude=11.95&hourly=temperature_2m&timezone=Europe%2FBerlin&forecast_days=7';
export function wetter(P, text, heute) {
  const h = JSON.parse(text).hourly, s = {};
  h.time.forEach((t, i) => { const [d, u] = t.split('T'), g = h.temperature_2m[i]; if (d >= heute && +u.slice(0, 2) >= 7 && +u.slice(0, 2) <= 20 && Number.isFinite(g)) (s[d] ||= []).push(g) });
  const tage = Object.fromEntries(Object.entries(s).filter(([, g]) => g.length >= 10).map(([d, g]) => [d, Math.round(g.reduce((a, b) => a + b) / g.length * 10) / 10]));
  if (!(heute in tage) || Object.values(tage).some(g => g < -35 || g > 45)) throw new Error('keine brauchbare Vorhersage');
  P.wetter = { am: heute, quelle: 'Open-Meteo.com', tage }; return `heute ${tage[heute]} °C, ${Object.keys(tage).length} Tage`;
}

export function schreiben(P) {
  const J = JSON.stringify, z = o => Object.entries(o).map(([k, v]) => `    ${J(k)}: ${J(v)}`).join(',\n');
  return `{\n  "geprueft": ${J(P.geprueft)},\n  "hinweis": ${J(P.hinweis)},\n  "sprit": ${J(P.sprit || null)},\n  "wetter": ${J(P.wetter || null)},\n  "abruf": {\n${z(P.abruf)}\n  },\n  "betreiber": {\n${z(P.betreiber)}\n  },\n  "einzeln": {\n${z(P.einzeln)}\n  },\n  "gemeldet": {\n${z(P.gemeldet || {})}\n  },\n  "neu": [\n${(P.neu || []).map(s => '    ' + J(s)).join(',\n')}\n  ],\n  "aktionen": [\n${(P.aktionen || []).map(a => '    ' + J(a)).join(',\n')}\n  ],\n  "funde": [\n${(P.funde || []).map(f => '    ' + J(f)).join(',\n')}\n  ],\n  "karten": [\n${P.karten.map(k => '    ' + J(k)).join(',\n')}\n  ]\n}\n`;
}

export async function lauf(P, holen, heute) {
  const zeilen = []; let gelesen = 0;
  for (const q of QUELLEN) {
    try {
      const html = await holen(q.url);
      let w; try { w = q.lesen(alsText(html)) } catch { w = q.lesen(alsRohtext(html)) }
      const log = eintragen(P, w, heute);
      P.abruf[q.name] = { ok: true, am: heute }; gelesen++;
      for (const pfad of Object.keys(w)) { const [a, r] = pfad.split(':'), n = r.split('/')[0], o = a === 'betreiber' ? P.betreiber[n] : P.karten.find(k => k.id === n); if (!o) continue; o.am = heute; if (a === 'betreiber' && o[r.split('/').pop()]?.[1] === w[pfad]) o.quelle = `Anbieterseite, ${heute.split('-').reverse().join('.')}` }
      if (q.notiz) P.karten.find(k => k.id === q.notiz[0]).note = q.notiz[1];
      zeilen.push(`✓ ${q.name}: ${log.length ? log.join('; ') : 'unverändert'}`);
    } catch (e) {
      P.abruf[q.name] = { ok: false, am: P.abruf[q.name]?.am ?? null };
      zeilen.push(`✗ ${q.name}: ${e.message}${e.cause ? ' [' + (e.cause.code || e.cause.message) + ']' : ''} (alter Preis bleibt)`);
    }
  }
  if (gelesen) P.geprueft = heute;
  hinweise(P, heute);
  return zeilen;
}

function hinweise(P, heute) {
  // Lange nicht lesbare Quellen stehen im Hinweis
  const alt = Object.entries(P.abruf).filter(([, a]) => !a.am || (new Date(heute) - new Date(a.am)) / 864e5 > 14);
  P.hinweis = alt.length ? 'Länger nicht automatisch geprüft: ' + alt.map(([n, a]) => n + (a.am ? ` (zuletzt ${a.am.split('-').reverse().join('.')})` : '')).join(', ') + '.' : '';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const P = JSON.parse(fs.readFileSync(DATEI, 'utf8'));
  const heute = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
  const holen = async (url, frist = 30000) => {
    const r = await fetch(url, { headers: { 'user-agent': 'Schluerf-Preispruefung/1.0 (privat, 1x pro Woche)', 'accept-language': 'de-DE' }, signal: AbortSignal.timeout(frist) });
    if (!r.ok) throw new Error('Antwort ' + r.status);
    return r.text();
  };
  // Täglich nur die offenen Betreiber-Meldungen, die Anbieterseiten einmal pro Woche
  const zeilen = process.argv.includes('--nur-meldungen') ? [] : await lauf(P, holen, heute);
  try {
    const box = {}; new Function('window', fs.readFileSync(fileURLToPath(new URL('../seite/daten.js', import.meta.url)), 'utf8'))(box);
    const r = await offeneDaten(box.DATEN.stations, async url => JSON.parse(await holen(url, 180000)), heute);
    zeilen.push(`✓ Betreiber-Meldungen: ${gemeldet(P, r.G, heute, r.dazu)}, ${Object.keys(r.G).length} zugeordnet (Meldungen, Register, Tarife: ${r.zahl.join(', ')})`);
    zeilen.push(`Anschlusszahlen weichen ab bei ${r.abgleich.length} Säulen:`, ...r.abgleich.map(a => '≠ ' + a));
    zeilen.push('  Neu aufgenommen: ' + (r.dazu.map(s => `${s.op}, ${s.street}, ${s.city}`).join(' | ') || 'keine'));
  } catch (e) {
    const a = P.abruf['Betreiber-Meldungen']; P.abruf['Betreiber-Meldungen'] = { ok: false, am: a?.am ?? null }; hinweise(P, heute);
    zeilen.push(`✗ Betreiber-Meldungen: ${e.message} (alte Preise bleiben)`);
  }
  try { zeilen.push('· Spritpreis: ' + sprit(P, alsText(await holen(SPRIT)), heute)) } catch (e) { zeilen.push(`✗ Spritpreis: ${e.message} (alter Wert bleibt)`) }
  try { zeilen.push('· Wetter: ' + wetter(P, await holen(WETTER), heute)) } catch (e) { zeilen.push(`✗ Wetter: ${e.message} (alte Vorhersage bleibt)`) }
  zeilen.push(...await pruefen(P, holen, heute, h => alsText(h) + ' ' + alsRohtext(h)), ...await suchen(P, holen, heute)); hinweise(P, heute); // täglich, weil Feeds nur die letzten Meldungen zeigen
  const neu = schreiben(P); JSON.parse(neu);
  fs.writeFileSync(DATEI, neu);
  console.log(zeilen.join('\n'));
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, '## Ladepreise\n\n' + zeilen.map(z => '- ' + z).join('\n') + '\n');
  // Nur wenn gar nichts lesbar war, soll der Lauf als Fehler gemeldet werden
  if (!Object.values(P.abruf).some(a => a.ok && a.am === heute)) process.exitCode = 1;
}
