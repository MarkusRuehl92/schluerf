// Macht aus autos.json (ein Datensatz je Auto) das, womit die App rechnet. Neue Autos brauchen nur einen Eintrag dort.
const Autos = {
  // Fehlerliste eines Datensatzes, leer = in Ordnung
  fehler(a) {
    const f = [], z = (k, lo, hi) => { if (typeof a[k] !== 'number' || a[k] < lo || a[k] > hi) f.push(`${k} fehlt oder unplausibel`) };
    if (!/^[a-z0-9-]+$/.test(a.id || '')) f.push('id: nur Kleinbuchstaben, Ziffern, Bindestrich');
    for (const k of ['marke', 'modell', 'variante', 'art']) if (!a[k]) f.push(k + ' fehlt');
    if (!['elektro', 'plug-in-hybrid'].includes(a.art)) f.push('art unbekannt');
    z('baujahr', 2010, 2040); z('akku_brutto', 3, 250); z('akku_netto', 2, 250); z('verbrauch', 8, 40); z('dc_kw', 0, 400);
    if (a.art === 'plug-in-hybrid') z('benzin_leer', 3, 20); // Liter je 100 km mit leerem Akku
    if (a.akku_netto > a.akku_brutto) f.push('akku_netto größer als akku_brutto');
    if (![1, 2, 3].includes(a.ac_phasen)) f.push('ac_phasen muss 1, 2 oder 3 sein');
    if (!a.ac?.length || a.ac.some(x => !(x.kw >= 2 && x.kw <= 22 && x.name) || a.ac_phasen && x.kw > a.ac_phasen * 7.4 + .1)) f.push('ac: Ladeleistung fehlt oder passt nicht zu den Phasen');
    if (!(a.start?.von >= 0 && a.start.bis <= 100 && a.start.bis > a.start.von)) f.push('start: von und bis');
    if (!a.quellen?.length || a.quellen.some(q => !q.titel || q.url && !/^https:\/\//.test(q.url))) f.push('quellen fehlen');
    if (!/^\d{4}-\d\d-\d\d$/.test(a.geprueft || '')) f.push('geprueft: Datum fehlt');
    return f;
  },
  zahl: n => String(n).replace('.', ','),
  // Was eine Säule mit so viel kW dem Auto liefert: 11 kW sind 3,7 kW je Phase, 22 kW sind 7,4 kW je Phase
  anSaeule: (kw, phasen) => phasen < 3 && kw > 7.4 ? Math.min(kw, kw / 22 * 7.4 * phasen) : kw,
  bauen(liste) {
    const r = {}, n = Autos.zahl;
    for (const a of liste) {
      if (Autos.fehler(a).length) continue;
      const max = Math.max(...a.ac.map(x => x.kw)), an11 = Math.round(Math.min(max, Autos.anSaeule(11, a.ac_phasen)) * 10) / 10;
      r[a.id] = {
        marke: a.marke, name: `${a.marke} ${a.modell}`, lang: `${a.marke} ${a.modell} ${a.variante}, ${a.baujahr}`, gross: a.akku_brutto, net: a.akku_netto, netSicher: !a.akku_netto_geschaetzt, dcKw: a.dc_kw, phasen: a.ac_phasen, hybrid: a.art !== 'elektro', use: a.verbrauch, leer: a.benzin_leer || 0,
        kw: a.ac.map(x => [x.kw, a.ac.length > 1 ? `${n(x.kw)} kW (${x.name})` : `${n(x.kw)} kW`]), von: a.start.von, bis: a.start.bis, quellen: a.quellen,
        kwInfo: max <= an11 ? `Lädt an jeder passenden AC-Säule mit höchstens ${n(max)} kW.` : `${n(max)} kW erreicht er nur an Säulen mit 22 kW. An Säulen mit 11 kW sind es höchstens ${n(an11)} kW.`,
        info: `${n(a.akku_brutto)} kWh brutto, ${n(a.akku_netto)} kWh nutzbar${a.akku_netto_geschaetzt ? ' (geschätzt)' : ''}. ${a.dc_kw ? '' : 'Lädt nur mit AC. '}${a.hinweis || ''}`.trim(),
      };
    }
    // Gleiche Namen unterscheidbar machen
    const alle = Object.values(r); for (const c of alle) if (alle.filter(x => x.name === c.name).length > 1) c.doppelt = 1; for (const c of alle) if (c.doppelt) c.name = c.lang;
    return r;
  },
};
if (typeof module !== 'undefined') module.exports = Autos;
