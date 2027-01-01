// Sucht Sonderaktionen: Schlagzeilen aus Nachrichten-Feeds und auffällige Preissenkungen einzelner Säulen.
// Schlagzeilen werden in der App nur als Hinweis mit Link gezeigt, nie als Preis eingerechnet.
export const FEEDS = [
  ['GoingElectric', 'https://www.goingelectric.de/feed/'],
  ['elektroauto-news', 'https://www.elektroauto-news.net/feed'],
  ['electrive', 'https://www.electrive.net/feed/'],
];
// Nur Anbieter, die es in der Region gibt oder deren Karten in der App stehen
const ANBIETER = { lidl: /\blidl\b/i, kaufland: /\bkaufland\b/i, aldi: /\baldi\b/i, vattenfall: /\b(vattenfall|netto)\b/i, enbw: /\benbw\b/i, ewe: /\bewe go\b/i, aral: /\b(aral|adac)\b/i, allego: /\ballego\b/i, eon: /\be\.on\b/i, ionity: /\bionity\b/i, shell: /\bshell\b/i, tesla: /\btesla\b.*(supercharger|laden\b|ladepreis)/i, maingau: /\bmaingau\b/i, lvp: /ladeverbund|\bn-ergie\b/i, sww: /stadtwerke weiden/i, swa: /stadtwerke amberg/i, swm: /stadtwerke münchen|\bswm\b/i, lichtblick: /\blichtblick\b/i, citywatt: /\bcitywatt\b/i, kia: /\bkia charge\b/i };
const LADEN = /\b(schnell|gratis)?lade(n|strom|preis|tarif|säule|saeule|karte|aktion|punkt|guthaben)|\baufladen\b|kwh/i;
const AKTION = /aktion|rabatt|gratis|kostenlos|umsonst|guthaben|bonus|günstig|billiger|senk|sonderpreis|(für|nur|ab) \d+([,.]\d+)? (cent|ct|euro|€)/i;
const GEGEN = /teurer|erhöh|steig|rückruf|leasing|\bagb\b|aktionär/i;
const klar = s => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, '').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

export function lesen(xml, quelle) {
  const items = xml.match(/<item\b[\s\S]*?<\/item>/gi);
  if (!items) throw new Error('keine Meldungen im Feed');
  const r = [];
  for (const i of items) {
    const feld = n => klar((i.match(new RegExp(`<${n}\\b[^>]*>([\\s\\S]*?)</${n}>`, 'i')) || [])[1] || '');
    const titel = feld('title').slice(0, 160), url = feld('link'), d = new Date(feld('pubDate'));
    if (!/^https:\/\/[^\s"'<>]+$/.test(url) || isNaN(d) || !AKTION.test(titel) || GEGEN.test(titel)) continue;
    if (!LADEN.test(titel)) continue;
    const netze = Object.keys(ANBIETER).filter(k => ANBIETER[k].test(titel));
    if (netze.length) r.push({ titel, url, am: d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' }), netze, quelle });
  }
  return { anzahl: items.length, funde: r };
}

const tage = (a, b) => (new Date(b) - new Date(a)) / 864e5;
export async function suchen(P, holen, heute) {
  const zeilen = [], neu = []; let ok = 0;
  for (const [name, url] of FEEDS) {
    try { const r = lesen(await holen(url), name); ok++; neu.push(...r.funde); zeilen.push(`✓ Aktionen bei ${name}: ${r.anzahl} Meldungen gelesen, ${r.funde.length} passend`) }
    catch (e) { zeilen.push(`✗ Aktionen bei ${name}: ${e.message}`) }
  }
  const da = new Set();
  P.funde = [...neu, ...(P.funde || [])].filter(f => tage(f.am, heute) <= 30 && !da.has(f.url) && da.add(f.url)).sort((a, b) => b.am.localeCompare(a.am) || a.url.localeCompare(b.url)).slice(0, 12);
  P.aktionen = (P.aktionen || []).filter(a => !a.bis || tage(a.bis, heute) <= 30);
  P.abruf['Aktionssuche'] = { ok: ok > 0, am: ok ? heute : P.abruf['Aktionssuche']?.am ?? null };
  return zeilen;
}

// Merkt sich je Säule den alten Preis, wenn der gemeldete um mindestens 4 Cent fällt.
// Nach 30 Tagen gilt der neue Preis als normal.
export function senkungen(alt, neu, heute) {
  for (const [id, n] of Object.entries(neu)) {
    const a = alt?.[id], vor = {};
    for (const t of ['ac', 'dc']) {
      if (!a?.[t] || !n[t]) continue;
      const v = a.vor?.[t], war = v && tage(v[1], heute) <= 30 ? v : null;
      if (war && war[0] - n[t][1] >= .039) vor[t] = war;
      else if (a[t][1] - n[t][1] >= .039) vor[t] = [a[t][1], heute];
    }
    if (Object.keys(vor).length) n.vor = vor; else delete n.vor;
  }
}

// Prüft täglich jede Aktion auf der Seite des Anbieters: Alle Angaben in „muss“ (Enddatum, Ort, Preis) müssen dort noch stehen.
// ok = Tag der letzten Bestätigung. Steht etwas nicht mehr da, endet die Aktion sofort. Ist die Seite nicht lesbar, zeigt die App sie höchstens 3 Tage weiter.
export async function pruefen(P, holen, heute, alsText) {
  const zeilen = [], klein = s => s.toLowerCase().replace(/\s+/g, ' ');
  for (const a of P.aktionen || []) {
    if (a.still || a.bis < heute) continue;
    if (!a.pruef) { delete a.ok; zeilen.push(`✗ Aktion ${a.id}: keine Anbieterseite zum Prüfen, wird nicht gezeigt`); continue }
    try {
      const t = klein(alsText(await holen(a.pruef.url))), fehlt = a.pruef.muss.filter(m => !t.includes(klein(m)));
      if (fehlt.length) { delete a.ok; zeilen.push(`✗ Aktion ${a.id}: nicht mehr bestätigt (${fehlt.join(', ')} fehlt), wird nicht gezeigt`) }
      else { a.ok = heute; zeilen.push(`✓ Aktion ${a.id}: vom Anbieter bestätigt`) }
    } catch (e) { zeilen.push(`✗ Aktion ${a.id}: Seite nicht lesbar (${e.message}), zuletzt bestätigt ${a.ok || 'nie'}`) }
  }
  return zeilen;
}
