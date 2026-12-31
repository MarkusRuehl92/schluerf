// Prüft das Auslesen an nachgebauten Seitenausschnitten: node werkzeug/test.mjs
import fs from 'node:fs'; import assert from 'node:assert'; import { lauf, QUELLEN } from './preise-holen.mjs';
const S = {
  'Lidl Plus': '<p>Der Discount-Preis je Kilowattstunde mit Lidl Plus betr&auml;gt:</p><p><b>AC:</b> 0,29€ je kWh</p><p>DC: 0,44&nbsp;€ je kWh</p><p>HPC: 0,47€ je kWh</p>',
  'Kaufland': '<p>für 27 Cent/kWh (AC)</p><h3>Wie viel kostet der Ladevorgang mit der Kaufland-App?</h3><li>AC: 0,29 Euro je kWh</li><li>DC: 0,44 Euro je kWh</li><li>HPC: 0,47 Euro</li><h3>Wie viel kostet der Ad-hoc-Ladevorgang?</h3><li>AC: 0,48 Euro je kWh</li><li>DC: 0,55 Euro je kWh</li>',
  'EWE Go': '• 0,52 € pro kWh an EWE Go Ladestationen • 0,62 € pro kWh an Partnerstationen',
  'ADAC e-Charge': '<td>Aral pulse Ladestationen: 0,55 €/kWh</td><td>andere Betreiber: 0,75 €/kWh</td>',
  'LadeVerbundPlus': '<td>LadeVerbundPlus-Tarif AC an LadeVerbundPlus Ladesäulen</td><td>55 ct/kWh</td><td>LadeVerbundPlus-Tarif DC an LadeVerbundPlus Ladesäulen</td><td>68 ct/kWh</td><td>Partner-Tarif AC an LadeVerbundPlus Ladesäulen</td><td>44 ct/kWh</td><td>Partner-Tarif DC an LadeVerbundPlus Ladesäulen</td><td>52 ct/kWh</td><td>Partner-Tarif AC an Ladesäulen außerhalb des LadeVerbundPlus*</td><td>66 ct/kWh</td><td>Partner-Tarif DC an Ladesäulen außerhalb des LadeVerbundPlus*</td><td>75 ct/kWh</td>',
  'Stadtwerke München': ['Flex-Tarif 0 €|0,49|0,59|0,79', 'Komfort-Tarif 4,95 €|0,44|0,54|0,74'].map(x => { const [n, e, a, d] = x.split('|'); return `<h3>${n}</h3> an SWM AC (Normalladen) ${e} €/kWh Laden bei anderen Anbietern (Roaming) AC (Normalladen) ${a} €/kWh DC / HPC (Schnellladen) ${d} €/kWh` }).join(' '),
};
// Feste Ausgangspreise, damit der Test nicht von den gerade gültigen Preisen abhängt
const lade = () => {
  const P = { ...JSON.parse(fs.readFileSync(new URL('../seite/preise.json', import.meta.url))), abruf: {}, geprueft: '2026-12-31' }, setze = (id, nets, roam) => { const c = P.karten.find(x => x.id === id); if (nets) c.nets = nets; if (roam) c.roam = roam }, q = (a, d) => ({ ac: [a, a], dc: [d, d] });
  setze('lidlplus', { lidl: q(.27, .42) }); setze('kauflandapp', { kaufland: q(.27, .42) }); setze('ewe', { ewe: q(.52, .52) }, q(.62, .62)); setze('adac', { aral: q(.55, .55) }, q(.75, .75));
  setze('lvp', { lvp: q(.55, .68) }); setze('lvp-p', { lvp: q(.44, .52) }, q(.65, .75)); setze('swm-f', null, q(.59, .79)); setze('swm-k', null, q(.54, .74)); Object.assign(P.betreiber.Kaufland, q(.46, .53));
  return P;
};
const u = Object.fromEntries(QUELLEN.map(q => [q.url, S[q.name]])), k = (P, id) => P.karten.find(x => x.id === id);
let P = lade(), z = await lauf(P, async x => u[x], '2027-01-04'); console.log(z.join('\n'));
assert.deepEqual(k(P, 'lidlplus').nets.lidl, { ac: [.29, .29], dc: [.44, .44] }); assert.deepEqual(P.betreiber.Kaufland.ac, [.48, .48]); assert.deepEqual(k(P, 'lvp-p').roam.ac, [.66, .66]); assert.deepEqual(k(P, 'swm-k').roam, { ac: [.54, .54], dc: [.74, .74] }); assert.equal(P.geprueft, '2027-01-04'); assert(z.every(x => x[0] === '✓'));
// Eine Quelle fällt aus: Datum bleibt aktuell, nach 14 Tagen steht sie im Hinweis
P = lade(); P.abruf = { 'Lidl Plus': { ok: true, am: '2026-12-31' } }; const ohne = async x => { if (x.includes('lidl')) throw new Error('weg'); return u[x] };
await lauf(P, ohne, '2027-01-04'); assert.equal(P.geprueft, '2027-01-04'); assert.equal(P.hinweis, ''); await lauf(P, ohne, '2027-01-18'); assert.match(P.hinweis, /Lidl Plus \(zuletzt 31\.12\.2026\)/); assert.deepEqual(k(P, 'lidlplus').nets.lidl.ac, lade().karten.find(x => x.id === 'lidlplus').nets.lidl.ac);
// Text nur im Skript
P = lade(); await lauf(P, async x => u[x] === S['Lidl Plus'] ? '<script>{"t":"\\u003cp\\u003eKilowattstunde mit Lidl Plus beträgt: AC: 0,28€ DC: 0,43€"}</script>' : u[x], '2027-01-04'); assert.deepEqual(k(P, 'lidlplus').nets.lidl.ac, [.28, .28]);
// Seite umgebaut oder Unsinn: alter Preis und altes Datum bleiben
P = lade(); const alt = JSON.stringify([P.betreiber, P.karten, P.geprueft]); z = await lauf(P, async () => '<h1>Neue Seite</h1>', '2027-01-04'); assert.equal(JSON.stringify([P.betreiber, P.karten, P.geprueft]), alt);
P = lade(); await lauf(P, async x => u[x] === S['Lidl Plus'] ? 'mit Lidl Plus beträgt: AC: 2,90€ DC: 0,99€' : u[x], '2027-01-04'); assert.deepEqual(k(P, 'lidlplus').nets.lidl, { ac: [.27, .27], dc: [.42, .42] });
console.log('Alle Prüfungen bestanden');
