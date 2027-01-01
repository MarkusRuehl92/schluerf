// Prüft das Auslesen an nachgebauten Seitenausschnitten: node werkzeug/test.mjs
import fs from 'node:fs'; import assert from 'node:assert'; import { lauf, gemeldet, schreiben, sprit, wetter, QUELLEN } from './preise-holen.mjs'; import { tarif, auswerten, punkte } from './offene-daten.mjs'; import { lesen, suchen, senkungen, pruefen } from './aktionen.mjs';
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
// Betreiber-Meldungen: Steuer, Zeitpreise, Zuordnung (Formate wie in der echten Schnittstelle)
const c = (type, price, x = {}) => ({ type, price, ...x }), n19 = { tax_included: false, taxes: [{ name: 'VAT', percentage: '19' }] }, tf = (elements, x = {}) => ({ currency: 'EUR', type: 'AD_HOC_PAYMENT', elements, ...x });
assert.deepEqual(tarif(tf([{ price_components: [c('ENERGY', .57142857, n19)] }, { price_components: [c('TIME', 6.05042017, n19)], restrictions: { min_duration: 7200 } }])), { p: [.68, .68], block: [120, .12, null], start: 0 });
assert.deepEqual(tarif(tf([{ price_components: [c('ENERGY', .6639, { tax_included: false, taxes: [{ percentage: '0.19000000000000000222' }] })] }])).p, [.79, .79]);
assert.deepEqual(tarif(tf([{ price_components: [c('FLAT', .83, n19)] }, { price_components: [c('ENERGY', .411, n19)] }])), { p: [.49, .49], block: null, start: .99 });
assert.deepEqual(tarif(tf([{ price_components: [c('ENERGY', .55)] }, { price_components: [c('TIME', 0)] }, { price_components: [c('TIME', .55)] }])), { p: [.55, .55], block: null, start: 0 });
assert.equal(tarif(tf([{ price_components: [c('ENERGY', .4)] }], { source: 'datex2_e_clearing_net' })), null); assert.equal(tarif(tf([{ price_components: [c('ENERGY', 0)] }])), null);
{
  const st = (id, op, net, street, lat, x = {}) => ({ id, op, net, street, city: 'Weiden i.d.OPf.', lat, lon: 12, ac: [2, 22], dc: null, ...x }), lo = (id, name, op, address, lat, e, t, x = {}) => ({ id, name, operator: { name: op }, address, city: 'Weiden in der Oberpfalz', coordinates: { lat, lon: 12 }, evses: [{ evse_id: e, connectors: [{ power_type: 'AC_3_PHASE', tariff_ids: t }] }], ...x });
  const S = [st('1', 'Stadtwerke Weiden', 'sww', 'Dr.-Pfleger-Straße 15', 49.1), st('2', 'Praxis Muster', 'small', 'Hauptstr. 5', 49.2), st('3', 'EnBW', 'enbw', 'Ring 1', 49.3), st('4', 'Tesla Supercharger', 'tesla', 'Keplerstraße 1', 49.4), st('5', 'Hotel A', 'small', 'Weg 9', 49.5)];
  const { G, offen } = auswerten(S, [lo('a', 'SW WEIDEN RATHAUS', 'ChargePoint', 'Dr.-Pfleger-Straße 15 E-Parkplatz', 49.1001, 'DECPIE1*1', ['t']), lo('b', 'Ladestation', 'Betreiber GmbH', 'Hauptstraße 5', 49.2, 'DE*X*1', ['t']), lo('c', 'Shell Keplerstrasse', 'Shell Recharge', 'Keplerstraße 1', 49.4, 'DE*SHL*1', ['t']), lo('d', 'Irgendwas', 'Plattform', 'ganz anders 7', 49.5, 'DE*HOT*E7*1', ['t']), lo('e', 'ACHTUNG: Private Ladestation', 'EnBW', 'Ring 1', 49.3, 'DE*P*1', ['t'])],
    [{ original_id: '5', coordinates: { lat: 49.5, lon: 12 }, evses: [{ evse_id: 'DE*HOT*E7*1' }] }], [tf([{ price_components: [c('ENERGY', .5)] }], { original_id: 't' })], '2027-01-04');
  assert.deepEqual(Object.keys(G).filter(i => i < 9), ['1', '2', '5']); assert.equal(G[1].sicher, 1); assert.equal(G[2].sicher, 0); assert.equal(G[5].sicher, 1); assert.deepEqual(G[1].ac, [.5, .5]); assert.deepEqual(offen.map(l => l.id), ['c']);
  const Q = lade(); Q.gemeldet = {}; gemeldet(Q, G, '2027-01-04'); assert.throws(() => gemeldet(Q, { 1: G[1] }, '2027-01-05')); assert.equal(Object.keys(Q.gemeldet).length, Object.keys(G).length);
  // Neue Säule im Umkreis wird aufgenommen, doppelte Einträge werden zusammengefasst, weit entfernte nicht
  const zob = lo('z', 'SW WEIDEN ZOB', 'ChargePoint', '20 Leibnizstraße', 49.6768, 'DE*Z*1', ['t'], { original_id: 'z1' }); zob.coordinates.lon = 12.156; const zob2 = { ...zob, original_id: 'z2', evses: [{ ...zob.evses[0], evse_id: 'DE*Z*2' }] };
  const r = auswerten(S, [zob, zob2, lo('w', 'Weit', 'Fern GmbH', 'Fernweg 1', 48, 'DE*W*1', ['t'])], [], [tf([{ price_components: [c('ENERGY', .5)] }], { original_id: 't' })], '2027-01-04');
  assert.equal(r.dazu.length, 1); assert.equal(r.dazu[0].op, 'Stadtwerke Weiden'); assert.equal(r.dazu[0].street, 'Leibnizstraße 20'); assert.equal(r.dazu[0].ac[0], 2); assert.deepEqual(r.G['m-z1'].ac, [.5, .5]);
}
// Aktionssuche: nur Schlagzeilen zu Laden, Aktion und einem Anbieter von hier
{
  const it = (t, d = 'Tue, 29 Dec 2026 10:00:00 +0000', l = 'https://x.de/' + encodeURIComponent(t)) => `<item><title><![CDATA[${t}]]></title><link>${l}</link><pubDate>${d}</pubDate></item>`;
  const ja = ['Lidl: E-Autos im Dezember für 27 Cent pro kWh laden', 'Vattenfall: Schnellladen zu Weihnachten für 0,39 €/kWh', 'Ladepreise: MAINGAU-Aktion bei IONITY, EnBW ad hoc günstiger', 'Kaufland senkt E-Auto-Ladepreise ab Januar 2027', 'Netto &#038; Vattenfall: Weihnachts-Rabatt beim Schnellladen'];
  const nein = ['Ladepflicht für Gebäude: Das ändert sich ab 1. Januar 2027', 'BYD Seal oder Tesla Model 3: Die Daten im Vergleich', 'Tesla senkt Preise für das Model Y', 'Lidl verkauft Balkonkraftwerk günstiger', 'EnBW erhöht Ladepreise', 'Neujahrsladen in Wiesbaden: Ladestrom für 27 Cent', 'Tesla Model 3: Neuwagen mit V2L, Ladekabel gratis'];
  const xml = '<rss><channel>' + [...ja, ...nein].map(t => it(t)).join('') + it('Lidl Aktion Ladestrom', undefined, 'javascript:alert(1)') + '</channel></rss>';
  assert.deepEqual(lesen(xml, 'x').funde.map(f => f.titel), ja.map(t => t.replace('&#038;', '&'))); assert.throws(() => lesen('<html>', 'x'));
  const P = lade(); P.funde = [{ titel: 'alt', url: 'https://x.de/a', am: '2026-11-01' }, { titel: 'jung', url: 'https://x.de/b', am: '2026-12-20' }]; P.aktionen = [{ id: 'weg', bis: '2026-11-01' }, { id: 'da', bis: '2027-01-14' }, { id: 'immer' }];
  await suchen(P, async () => xml, '2026-12-31'); assert.equal(P.funde.length, 6); assert.deepEqual(P.aktionen.map(a => a.id), ['da', 'immer']); assert(P.abruf.Aktionssuche.ok);
  await suchen(P, async () => { throw new Error('weg') }, '2027-01-01'); assert.equal(P.funde.length, 6); assert.deepEqual(P.abruf.Aktionssuche, { ok: false, am: '2026-12-31' });
  const Z = JSON.parse(schreiben(P)); assert.equal(Z.funde.length, 6); assert.equal(Z.aktionen.length, 2);
  // Senkung wird gemerkt, bleibt 30 Tage stehen und endet, wenn der Preis wieder steigt
  const a = { 1: { dc: [.49, .49] } }, b = { 1: { dc: [.39, .39] } }, c2 = { 1: { dc: [.39, .39] } }, d = { 1: { dc: [.49, .49] } }, e = { 1: { dc: [.39, .39] } }, w = { 1: { dc: [.47, .47] } };
  senkungen(a, b, '2027-01-02'); assert.deepEqual(b[1].vor, { dc: [.49, '2027-01-02'] }); senkungen(b, c2, '2027-01-20'); assert.deepEqual(c2[1].vor, b[1].vor); senkungen(c2, d, '2027-01-21'); assert(!d[1].vor); senkungen(b, e, '2027-02-20'); assert(!e[1].vor); senkungen(a, w, '2027-01-02'); assert(!w[1].vor);
}
// In der App: Aktion gilt nur im Zeitraum, dauerhafte Änderung bis zur nächsten Prüfung der Karte
{
  const code = ['verbinden', 'rechner'].map(n => fs.readFileSync(new URL(`../seite/${n}.js`, import.meta.url), 'utf8').replace(/^if \(typeof module.*$/m, ''));
  const am = (tag, cam = '2026-12-31') => {
    const st = (id, op, net) => ({ id, op, net, lat: 49, lon: 12, ac: [1, 22], dc: [1, 150] }), window = { DATEN: { stations: [st('l', 'Lidl', 'lidl'), st('v', 'Vatt', 'small')] }, PREISE: { einzeln: {}, betreiber: {}, gemeldet: { v: { dc: [.39, .39], am: '2026-12-31', sicher: 1, orte: [] } }, karten: [{ id: 'k', name: 'K', fee: 0, once: 0, am: cam, block: null, nets: { lidl: { ac: [.29, .29], dc: [.44, .44] } }, roam: null }],
      aktionen: [{ id: '1', titel: 't', netz: 'lidl', typ: 'dc', karten: { k: .27 }, von: '2026-12-01', bis: '2026-12-31', ok: '2026-12-30' }, { id: '9', titel: 'unbelegt', netz: 'lidl', typ: 'dc', karten: { k: .1 }, von: '2026-12-01', bis: '2027-12-31', ok: '2026-12-20' }, { id: '8', titel: 'nie belegt', netz: 'lidl', typ: 'dc', karten: { k: .1 }, von: '2026-12-01', bis: '2027-12-31' }, { id: '2', titel: 't', op: 'Vatt', typ: 'dc', preis: .39, danach: [.44, .49], von: '2026-12-14', bis: '2026-12-31', ok: '2026-12-31' }, { id: '3', netz: 'lidl', typ: 'dc', karten: { k: .42 }, still: 1, von: '2027-01-01' }] } };
    class Zeit extends Date { constructor(...x) { x.length ? super(...x) : super(tag + 'T12:00') } }
    return new Function('window', 'Date', code.join('\n') + ';const D=window.DATEN,w=s=>Rechner.wege(s,"dc",Rechner.ladung({net:58},{von:20,bis:80,verlust:5,saeule:150,auto:100}),D.cards,{proMonat:4})[0];return{l:w(D.stations[0]),v:w(D.stations[1]),n:D.aktionen.length}')(window, Zeit);
  };
  let r = am('2026-12-31'); assert.equal(r.l.p[1], .27); assert.equal(r.l.akt.id, '1'); assert.equal(r.v.p[1], .39); assert.equal(r.v.akt.id, '2'); assert.equal(r.n, 2);
  r = am('2027-01-01'); assert.equal(r.l.p[1], .42); assert(!r.l.akt); assert.deepEqual(r.v.p, [.44, .49]); assert(!r.v.akt); assert.equal(r.n, 0);
  assert.equal(am('2027-01-02', '2027-01-01').l.p[1], .44); // geprüfter Kartenpreis geht vor
}
// Eingetragene Aktionen: vollständig, plausibel und wirklich einer Säule und Karte zuzuordnen
{
  const P = JSON.parse(fs.readFileSync(new URL('../seite/preise.json', import.meta.url))), window = {}; new Function('window', fs.readFileSync(new URL('../seite/daten.js', import.meta.url), 'utf8'))(window);
  const S = [...window.DATEN.stations, ...(P.neu || [])], tag = d => /^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(new Date(d)), gut = p => p >= .05 && p <= 1.5, ids = new Set();
  for (const a of P.aktionen || []) {
    const m = 'Aktion ' + a.id + ': '; assert(a.id && !ids.has(a.id), m + 'id fehlt oder doppelt'); ids.add(a.id);
    assert(a.titel && ['ac', 'dc'].includes(a.typ) && tag(a.von) && tag(a.am), m + 'titel, typ, von oder am'); assert(a.still || tag(a.bis) && a.bis >= a.von, m + 'bis fehlt oder liegt vor von');
    assert(a.still || a.bis < '2027-01-01' || /^https:\/\//.test(a.pruef?.url) && a.pruef.muss?.length > 1, m + 'pruef mit Anbieterseite und Angaben fehlt'); assert(a.still || a.text && /^https:\/\//.test(a.url), m + 'text oder url'); assert(!a.netz !== !a.op, m + 'genau eins von netz und op');
    assert(!a.karten || a.netz, m + 'karten nur mit netz'); for (const [k, p] of Object.entries(a.karten || {})) assert(P.karten.some(c => c.id === k) && gut(p), m + 'Karte ' + k);
    assert(a.preis == null || gut(a.preis), m + 'preis'); if (!a.still && !S.some(s => (a.netz ? s.net === a.netz : s.op === a.op) && s[a.typ])) console.log('Hinweis: ' + m + 'passt zu keiner Säule');
  }
}
// Aktion täglich beim Anbieter bestätigen; Lidl-Seite seit Januar 2027; Anschlüsse zählen
{
  const P = lade(), A = () => ({ id: 'a', bis: '2027-01-14', ok: '2027-01-01', pruef: { url: 'https://x.de', muss: ['14.01.2027', 'IONITY'] } }), t = h => h;
  P.aktionen = [A()]; await pruefen(P, async () => 'bis 14.01.2027 bei  Ionity', '2027-01-02', t); assert.equal(P.aktionen[0].ok, '2027-01-02');
  await pruefen(P, async () => { throw new Error('weg') }, '2027-01-03', t); assert.equal(P.aktionen[0].ok, '2027-01-02');
  await pruefen(P, async () => 'Die Aktion ist beendet', '2027-01-04', t); assert(!P.aktionen[0].ok);
  const L = lade(), url = QUELLEN[0].url; L.betreiber.Lidl ??= { ac: [.48, .48], dc: [.55, .55] };
  await lauf(L, async x => { if (x !== url) throw new Error('aus'); return '<p>Zum Discountpreis lädst du über die Lidl Plus App.</p><p>Discountpreis mit Lidl Plus</p><p>AC: 0,26 € / kWh</p><p>DC: 0,41 € / kWh</p><p>HPC: 0,45 € / kWh</p><p>Ad-hoc-Preis (Direktzahlung ohne App)</p><p>AC: 0,46 € / kWh</p><p>DC: 0,53 € / kWh</p>' }, '2027-01-04');
  assert.deepEqual(L.karten.find(c => c.id === 'lidlplus').nets.lidl, { ac: [.26, .26], dc: [.41, .41] }); assert.deepEqual([L.betreiber.Lidl.ac, L.betreiber.Lidl.dc], [[.46, .46], [.53, .53]]);
  const e = (id, art, status, tag, kw = 22) => ({ evse_id: id, status, last_updated: tag, connectors: [{ standard: art, power_type: art === 'IEC_62196_T2' ? 'AC_3_PHASE' : 'DC', max_electric_power: kw * 1000 }] });
  const p = punkte([{ evses: [e('a', 'IEC_62196_T2', 'INOPERATIVE', '2026-12-01T10:00:00Z'), e('b', 'CHADEMO', 'AVAILABLE', '2026-12-01', 50), e('c', 'IEC_62196_T2_COMBO', 'AVAILABLE', '2026-12-01', 50)] }]);
  assert.deepEqual([p.ac, p.dc, p.aus], [[1, 22], [1, 50], { ac: '2026-12-01T10:00:00Z', dc: null }]);
}
// Autodatenbank: jeder Datensatz vollständig, und die Ladeleistung je Säule stimmt
{
  const L = JSON.parse(fs.readFileSync(new URL('../seite/autos.json', import.meta.url))).autos, A = new Function(fs.readFileSync(new URL('../seite/autos.js', import.meta.url), 'utf8').replace(/^if \(typeof module.*$/m, '') + ';return Autos')();
  for (const a of L) assert.deepEqual(A.fehler(a), [], 'Auto ' + a.id); assert.equal(new Set(L.map(a => a.id)).size, L.length, 'Auto-id doppelt');
  const kw = (id, max, s) => +Math.min(max, A.anSaeule(s, A.bauen(L)[id].phasen)).toFixed(1);
  assert.deepEqual([kw('grandland', 7.4, 22), kw('grandland', 7.4, 11), kw('grandland', 3.7, 22), kw('kuga', 3.7, 22), kw('ev2', 11, 22), kw('ev2', 22, 22), kw('ev2', 22, 11)], [7.4, 3.7, 3.7, 3.7, 11, 22, 11]);
  assert.equal(+A.anSaeule(11, 2).toFixed(1), 7.4); assert(A.fehler({ ...L[1], akku_netto: 99 }).length); assert(A.fehler({ ...L[1], quellen: [] }).length); assert(!A.bauen([{ ...L[1], ac: [] }]).kuga);
}
// Leistung je Phase gemeldet (7 statt 22 kW) wird erkannt, echte Abweichungen bleiben
{
  const st = id => ({ id, op: 'X', net: 'small', lat: 49, lon: 12, ac: [8, 22] }), g = kw => ({ ac: [.6, .6], am: '2027-01-01', sicher: 1, orte: [], punkte: { ac: [8, kw] } });
  const window = { DATEN: { stations: [st('a'), st('b')] }, PREISE: { einzeln: {}, betreiber: {}, karten: [], gemeldet: { a: g(7), b: g(11) } } };
  new Function('window', fs.readFileSync(new URL('../seite/verbinden.js', import.meta.url), 'utf8'))(window); assert.deepEqual(window.DATEN.stations.map(s => s.ac[1]), [22, 11]);
}
// Spritpreis: aktueller Wert wird übernommen, älterer Stand ändert nichts, Unsinn wird abgelehnt
{
  const s = (e, d) => `E10 Preise Amberg Ein Liter E10 kostet aktuell ⌀ ${e} Euro - basierend auf den Preisen an 12 Tankstellen in Amberg. (Stand: ${d}, 14:20 Uhr)`, P = { ...lade(), sprit: { e10: 2.03, am: '2027-01-01' } };
  sprit(P, s('1,86', '30.12.2026'), '2027-01-02'); assert.equal(P.sprit.e10, 2.03);
  sprit(P, s('2,05', '03.01.2027'), '2027-01-04'); assert.deepEqual([P.sprit.e10, P.sprit.am], [2.05, '2027-01-03']);
  for (const x of [s('0,20', '04.01.2027'), s('3,20', '04.01.2027'), 'Bitte bestätigen']) assert.throws(() => sprit(P, x, '2027-01-04'));
  assert.equal(JSON.parse(schreiben(P)).sprit.e10, 2.05);
}
// Wetter: Mittel über den Tag, Unsinn wird abgelehnt
{
  const P = lade(), tag = (d, g) => Array.from({ length: 24 }, (_, i) => [`${d}T${String(i).padStart(2, '0')}:00`, i < 7 || i > 20 ? -20 : g]), m = l => JSON.stringify({ hourly: { time: l.map(x => x[0]), temperature_2m: l.map(x => x[1]) } });
  wetter(P, m([...tag('2027-01-04', -1.5), ...tag('2027-01-05', 3)]), '2027-01-04'); assert.deepEqual(P.wetter.tage, { '2027-01-04': -1.5, '2027-01-05': 3 });
  assert.equal(JSON.parse(schreiben(P)).wetter.tage['2027-01-05'], 3);
  assert.throws(() => wetter(P, m(tag('2027-01-04', 80)), '2027-01-04')); assert.throws(() => wetter(P, '<html>', '2027-01-04')); assert.throws(() => wetter(P, m(tag('2027-01-03', 3)), '2027-01-04'));
}
console.log('Alle Prüfungen bestanden');
