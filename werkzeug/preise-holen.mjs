// Holt die Ladepreise von den Seiten der Anbieter und schreibt sie in seite/preise.json.
// Läuft wöchentlich über .github/workflows/preise.yml. Von Hand: node werkzeug/preise-holen.mjs
// Grundsatz: Nur klar gelesene, plausible Preise übernehmen. Sonst bleibt der alte Preis stehen.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const DATEI = fileURLToPath(new URL('../seite/preise.json', import.meta.url));
const zahl = s => Math.round(parseFloat(s.replace(',', '.')) * 100) / 100;
const cent = s => Math.round(parseFloat(s.replace(',', '.'))) / 100;
const EUR = '(\\d[,.]\\d{2})\\s*(?:€|Euro|EUR)';
const lies = (t, muster, um = zahl) => { const m = t.match(new RegExp(muster, 'i')); if (!m) throw new Error('nicht gefunden: ' + muster.slice(0, 60)); return um(m[1]) };
const ab = (t, wort) => { const i = t.search(new RegExp(wort, 'i')); if (i < 0) throw new Error('Abschnitt fehlt: ' + wort); return t.slice(i) };

// ziel: Pfad in preise.json. „karte:id/netz/art“, „karte:id/*/art“ (fremde Säulen) oder „betreiber:Name/art“
export const QUELLEN = [
  { name: 'Lidl Plus', url: 'https://www.lidl.de/c/e-ladesaeulen/s10007751', notiz: ['lidlplus', 'Kostenlos, mit Lidl Pay. Gilt an Lidl-Säulen und nur zu den Öffnungszeiten.'], lesen: t => {
    const a = ab(t, 'mit Lidl Plus beträgt');
    return { 'karte:lidlplus/lidl/ac': lies(a, 'AC:\\s*' + EUR), 'karte:lidlplus/lidl/dc': lies(a, 'DC:\\s*' + EUR) };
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
    if (art === 'betreiber') Object.assign(ort, { quelle: `Anbieterseite, ${heute.split('-').reverse().join('.')}`, sicher: 1 });
  }
  return log;
}

function schreiben(P) {
  const J = JSON.stringify, z = o => Object.entries(o).map(([k, v]) => `    ${J(k)}: ${J(v)}`).join(',\n');
  return `{\n  "geprueft": ${J(P.geprueft)},\n  "hinweis": ${J(P.hinweis)},\n  "abruf": {\n${z(P.abruf)}\n  },\n  "betreiber": {\n${z(P.betreiber)}\n  },\n  "einzeln": {\n${z(P.einzeln)}\n  },\n  "karten": [\n${P.karten.map(k => '    ' + J(k)).join(',\n')}\n  ]\n}\n`;
}

export async function lauf(P, holen, heute) {
  const zeilen = []; let gelesen = 0;
  for (const q of QUELLEN) {
    try {
      const html = await holen(q.url);
      let w; try { w = q.lesen(alsText(html)) } catch { w = q.lesen(alsRohtext(html)) }
      const log = eintragen(P, w, heute);
      P.abruf[q.name] = { ok: true, am: heute }; gelesen++;
      if (q.notiz) P.karten.find(k => k.id === q.notiz[0]).note = q.notiz[1];
      zeilen.push(`✓ ${q.name}: ${log.length ? log.join('; ') : 'unverändert'}`);
    } catch (e) {
      P.abruf[q.name] = { ok: false, am: P.abruf[q.name]?.am ?? null };
      zeilen.push(`✗ ${q.name}: ${e.message}${e.cause ? ' [' + (e.cause.code || e.cause.message) + ']' : ''} (alter Preis bleibt)`);
    }
  }
  // „Geprüft am“ gilt, wenn die meisten Quellen lesbar waren. Lange nicht lesbare Quellen stehen im Hinweis.
  if (gelesen >= 4) P.geprueft = heute;
  const alt = Object.entries(P.abruf).filter(([, a]) => !a.am || (new Date(heute) - new Date(a.am)) / 864e5 > 14);
  P.hinweis = alt.length ? 'Länger nicht automatisch geprüft: ' + alt.map(([n, a]) => n + (a.am ? ` (zuletzt ${a.am.split('-').reverse().join('.')})` : '')).join(', ') + '.' : '';
  return zeilen;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const P = JSON.parse(fs.readFileSync(DATEI, 'utf8'));
  const heute = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
  const holen = async url => {
    const r = await fetch(url, { headers: { 'user-agent': 'Schluerf-Preispruefung/1.0 (privat, 1x pro Woche)', 'accept-language': 'de-DE' }, signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error('Antwort ' + r.status);
    return r.text();
  };
  const zeilen = await lauf(P, holen, heute);
  const neu = schreiben(P); JSON.parse(neu);
  fs.writeFileSync(DATEI, neu);
  console.log(zeilen.join('\n'));
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, '## Ladepreise\n\n' + zeilen.map(z => '- ' + z).join('\n') + '\n');
  // Nur wenn gar nichts lesbar war, soll der Lauf als Fehler gemeldet werden
  if (!Object.values(P.abruf).some(a => a.ok && a.am === heute)) process.exitCode = 1;
}
