// Preise ohne Karte aus den Pflichtmeldungen der Betreiber (AFIR, Mobilithek),
// gebündelt und ohne Anmeldung angeboten von MobiData BW: https://mobidata-bw.de/dataset/e-ladesaulen
export const API = 'https://api.mobidata-bw.de/ocpdb/api/public/ocpi/2.2';
const API3 = API.replace('2.2', '3.0'); // hier stehen die Tarife unter der Kennung, die am Anschluss hängt
const FELD = 'lat_min=49.29&lat_max=49.83&lon_min=11.63&lon_max=12.39';
const p2 = n => Math.round(n * 100) / 100;

// Ein Tarif → {p: [von, bis] in €/kWh inkl. MwSt., block: [ab Minute, €/Min., null], start: €} oder null
export function tarif(t) {
  if (!t || t.currency !== 'EUR' || (t.type && t.type !== 'AD_HOC_PAYMENT')) return null;
  const strom = [], zeit = []; let start = 0;
  for (const e of t.elements || []) for (const c of e.price_components || []) {
    let f = 1;
    if (c.tax_included === false) {
      let v = parseFloat(c.taxes?.[0]?.percentage);
      if (!(v > 0)) return null; // Nettopreis ohne Steuersatz: nicht zu gebrauchen
      if (v < 1) v *= 100;
      f = 1 + v / 100;
    } else if (c.tax_included == null && t.source === 'datex2_e_clearing_net') return null; // dort netto, aber nicht gekennzeichnet
    const w = c.price * f;
    if (!(w > 0)) continue;
    if (c.type === 'ENERGY') strom.push(p2(w));
    else if (c.type === 'FLAT') start = Math.max(start, p2(w));
    else if (c.type === 'TIME' || c.type === 'PARKING_TIME') zeit.push([Math.round((e.restrictions?.min_duration || 0) / 60), w, c.price]);
  }
  const lo = Math.min(...strom), hi = Math.max(...strom);
  if (!strom.length || lo < .05 || hi > 1.5 || start > 5) return null;
  // Zeitpreise gelten je Stunde; manche Betreiber melden je Minute oder wiederholen den kWh-Preis
  const z = zeit.filter(([ab, w]) => !(ab === 0 && strom.includes(p2(w)))).map(([ab, w]) => [ab, w >= 1 ? w / 60 : w]).filter(([, w]) => w <= .6).sort((a, b) => a[0] - b[0])[0];
  return { p: [lo, hi], block: z ? [z[0], Math.round(z[1] * 1000) / 1000, null] : null, start };
}

const LEER = new Set('gmbh co kg ag ek inh mbh und der die das am an im in de ladestation ladesaeule ladepunkt germany deutschland autohaus gemeinde stadt markt landkreis energie strasse str recharge charging emobil mobil haus bmw station parkplatz'.split(' '));
const worte = s => String(s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, ' ').trim();
const AUCH = { lvp: 'n ergie ladeverbundplus nergie', sww: 'swweiden stadtwerkeweiden', swa: 'stadtwerkeamberg swamberg', enloe: 'energieloesung', inas: 'infrastrukturamberg inas', aldi: 'aldi', eon: 'eon' };
function gleicherBetreiber(loc, s) {
  const eng = worte(`${loc.operator?.name} ${loc.name}`).replace(/ /g, ''), ort = new Set(worte(s.city + ' ' + loc.city).split(' '));
  if ((AUCH[s.net] || '').split(' ').some(w => w && eng.includes(w))) return true;
  return worte(s.op).split(' ').some(w => w.length > 3 && !LEER.has(w) && !ort.has(w) && eng.includes(w));
}
const strasse = s => worte(s).replace(/strasse|str\b/g, '').replace(/ /g, '');
const nr = s => (String(s).match(/\d+/) || [''])[0];
const meter = (a, b, c, d) => { const x = (d - b) * Math.cos(a * Math.PI / 180); return Math.hypot(c - a, x) * 111195 };
const evse = s => { const n = String(s).toUpperCase().replace(/[^A-Z0-9]/g, ''); return n.startsWith('BNETZA') ? '' : n };

// Ordnet gemeldete Standorte unseren Säulen zu: [Meldung, Säule, sicher?]
const PLATTFORM = /^(chargepoint|wirelane|reev|mennekes|ladebusiness)/i; // Technikfirmen, die für andere melden
export function zuordnen(stationen, meldungen, register) {
  const perId = new Map(stationen.map(s => [s.id, s])), perEvse = new Map();
  const nah = (loc, m) => stationen.map(s => [meter(loc.coordinates.lat, loc.coordinates.lon, s.lat, s.lon), s]).filter(x => x[0] <= m).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const alleIds = l => [l.original_id, ...(l.charging_pool || []).map(c => c.original_uid), ...(l.evses || []).map(e => (String(e.original_uid).match(/^BNETZA\*(\d+)/) || [])[1])];
  for (const r of register) {
    const s = alleIds(r).map(i => perId.get(String(i))).find(Boolean) || nah(r, 60).find(s => gleicherBetreiber(r, s));
    if (s) for (const e of r.evses || []) if (evse(e.evse_id)) perEvse.set(evse(e.evse_id), s);
  }
  const treffer = [], offen = [];
  for (const l of meldungen) {
    if (/privat|kein öffentlich|nicht öffentlich/i.test(l.name || '')) continue;
    const typ = new Set((l.evses || []).flatMap(e => e.connectors.map(c => /^AC/.test(c.power_type) ? 'ac' : 'dc'))), passt = s => [...typ].some(t => s[t]);
    let s = (l.evses || []).map(e => perEvse.get(evse(e.evse_id))).find(Boolean), sicher = 1;
    s ||= nah(l, 300).find(x => passt(x) && gleicherBetreiber(l, x));
    if (!s) { // gleiche Adresse, aber anders benannter Betreiber: nur bei Eindeutigkeit und als unsicher
      const k = nah(l, 3000).filter(x => passt(x) && strasse(x.street) === strasse(l.address) && (!l.postal_code || !x.zip || l.postal_code === x.zip));
      if (k.length === 1 && nr(l.address) && ['small', 'other'].includes(k[0].net)) { s = k[0]; sicher = l.postal_code && l.postal_code === k[0].zip && nr(l.address) === nr(k[0].street) ? 1 : 0 }
    }
    if (!s) { // steht fast genau dort, nur die Schreibweise weicht ab
      const k = nah(l, 40).filter(passt);
      if (k.length === 1 && (['small', 'other'].includes(k[0].net) || PLATTFORM.test(l.operator?.name))) { s = k[0]; sicher = 0 }
    }
    s ? treffer.push([l, s, sicher]) : offen.push(l);
  }
  return { treffer, offen };
}

// Gemeldete Säulen, die im Register fehlen, als neue Standorte (nur im Umkreis von 15 km)
const MITTE = [['Amberg', 49.4454, 11.8583], ['Hirschau', 49.5437, 11.9463], ['Weiden', 49.6768, 12.1561], ['Weiden', 49.6353, 12.142]];
const NETZE = [[/stadtwerke weiden|^sw weiden/i, 'sww', 'Stadtwerke Weiden'], [/enbw/i, 'enbw', 'EnBW'], [/\bewe\b/i, 'ewe', 'EWE Go'], [/lidl/i, 'lidl', 'Lidl'], [/allego/i, 'allego', 'Allego'], [/tesla/i, 'tesla', 'Tesla Supercharger'], [/shell/i, 'shell', 'Shell Recharge'], [/energiel(ö|oe)sung/i, 'enloe', 'Energielösung'], [/aral/i, 'aral', 'Aral pulse']];
export function neue(offen, stationen) {
  const je = new Map();
  for (const l of offen) {
    const { lat, lon } = l.coordinates, reg = [...new Set(MITTE.filter(m => meter(lat, lon, m[1], m[2]) <= 15000).map(m => m[0]))];
    if (!reg.length || stationen.some(s => meter(lat, lon, s.lat, s.lon) < 150 && (gleicherBetreiber(l, s) || meter(lat, lon, s.lat, s.lon) < 40))) continue;
    const n = l.operator?.name || '', eng = NETZE.find(([r]) => r.test(n) || r.test(l.name || '')), k = eng?.[1] + strasse(l.address) + worte(l.city).slice(0, 6) + (eng ? '' : n);
    const plattform = PLATTFORM.test(n), privat = !eng && /^[A-ZÄÖÜ][a-zäöüß]+ [A-ZÄÖÜ][a-zäöüß]+$/.test(n) && !/hotel|gasthof|mer |energ|landkreis|markt/i.test(n);
    const s = je.get(k) || { id: 'm-' + l.original_id, net: eng?.[1] || 'small', op: eng?.[2] || (privat ? 'Privater Anbieter' : plattform ? 'Betreiber über ' + n.replace(/ (Digital Services )?GmbH/, '') : n), spot: privat || (!eng && /^chargepoint/i.test(n)) || (l.name || '') === n ? '' : (l.name || '').replace(/^Ladestation /, ''), street: l.address.replace(/^(\d+\w?) (.+)$/, '$2 $1'), zip: l.postal_code || '', city: (l.city || '').replace('Weiden in der Oberpfalz', 'Weiden i.d.OPf.'), lat, lon, reg, open: l.opening_times?.twentyfourseven ? '24/7' : '', ac: null, dc: null, _l: [] };
    for (const e of l.evses || []) {
      const c = (e.connectors || []).map(c => [/^AC/.test(c.power_type) ? 'ac' : 'dc', c.max_electric_power / 1000]).sort((a, b) => b[1] - a[1])[0]; if (!c) continue;
      s[c[0]] = [(s[c[0]]?.[0] || 0) + 1, Math.max(s[c[0]]?.[1] || 0, Math.round(c[1]))];
    }
    if (s.ac && s.ac[1] > 22) s.ac[1] = 22;
    s._l.push(l); if (s.ac || s.dc) je.set(k, s);
  }
  return [...je.values()];
}

// Zählt die Ladepunkte, die der Betreiber selbst meldet: {ac: [Anzahl, kW], dc: [...]}. Reine CHAdeMO-Stecker zählen nicht (passen nicht ans CCS-Auto).
export function punkte(locs) {
  const r = { ac: new Map(), dc: new Map() };
  for (const l of locs) for (const e of l.evses || []) {
    const c = (e.connectors || []).filter(c => c.standard !== 'CHADEMO'); if (!c.length || e.status === 'REMOVED') continue;
    const typ = c.some(c => !/^AC/.test(c.power_type)) ? 'dc' : 'ac', kw = Math.round(Math.max(...c.map(c => c.max_electric_power || 0)) / 1000);
    r[typ].set(evse(e.evse_id) || e.uid, [kw, e.status, e.last_updated || '']);
  }
  const z = m => m.size ? [m.size, Math.max(...[...m.values()].map(x => x[0]))] : null, // seit wann kein einziger Punkt mehr läuft
    aus = m => m.size && [...m.values()].every(x => /OUTOFORDER|INOPERATIVE/.test(x[1]) && x[2]) ? [...m.values()].map(x => x[2]).sort().pop() : null;
  return { ac: z(r.ac), dc: z(r.dc), aus: { ac: aus(r.ac), dc: aus(r.dc) } };
}

export function auswerten(stationen, meldungen, register, tarife, heute) {
  const T = new Map(tarife.map(t => [t.original_id, tarif(t)])), { treffer, offen } = zuordnen(stationen, meldungen, register), G = {}, dazu = neue(offen, stationen);
  for (const s of dazu) { for (const l of s._l) treffer.push([l, s, 1]); delete s._l }
  for (const [l, s, sicher] of treffer) {
    const g = G[s.id] ??= { ac: null, dc: null, block: {}, start: {}, am: heute, sicher, orte: [] };
    g.orte.push(l.id); g.sicher = Math.min(g.sicher, sicher);
    for (const e of l.evses || []) for (const c of e.connectors || []) {
      const typ = /^AC/.test(c.power_type) ? 'ac' : 'dc'; if (!s[typ]) continue;
      for (const id of c.tariff_ids || []) {
        const t = T.get(id); if (!t) continue;
        g[typ] = g[typ] ? [Math.min(g[typ][0], t.p[0]), Math.max(g[typ][1], t.p[1])] : [...t.p];
        if (t.block && (!g.block[typ] || t.block[1] > g.block[typ][1])) g.block[typ] = t.block;
        if (t.start) g.start[typ] = Math.max(g.start[typ] || 0, t.start);
      }
    }
  }
  const abgleich = [], je = {}, perId = new Map([...stationen, ...dazu].map(s => [s.id, s]));
  for (const [l, s] of treffer) (je[s.id] ??= []).push(l);
  for (const [id, locs] of Object.entries(je)) {
    const p = punkte(locs), s = perId.get(id), x = t => t ? t.join('×') : '–';
    G[id].punkte = { ac: p.ac, dc: p.dc };
    if (['ac', 'dc'].some(t => (s[t]?.[0] || 0) !== (p[t]?.[0] || 0))) abgleich.push(`${s.op}, ${s.street}, ${s.city} [sicher ${G[id].sicher}, ${locs.length} Meldung(en)]: Register AC ${x(s.ac)} DC ${x(s.dc)} | gemeldet AC ${x(p.ac)} DC ${x(p.dc)}`);
    for (const t of ['ac', 'dc']) if (p.aus[t] && (new Date(heute) - new Date(p.aus[t])) / 864e5 > 3) (G[id].aus ??= {})[t] = p.aus[t].slice(0, 10);
  }
  for (const g of Object.values(G)) for (const k of ['block', 'start']) if (!Object.keys(g[k]).length) delete g[k];
  return { G, offen, dazu, abgleich };
}

// Regeln der Schnittstelle: Abfragen ab 500 Einträgen oder mit offset sind begrenzt, bei 429 später erneut fragen.
// Deshalb kleine Abfragen für die Region, nacheinander, und Geduld bei Andrang.
const warte = s => new Promise(ok => setTimeout(ok, s * 1000));
export async function offeneDaten(stationen, holeJson, heute, pausen = [20, 45, 90, 150, 240]) {
  const hole = async url => {
    for (let i = 0; ; i++) {
      try { return await holeJson(url) } catch (e) { if (!/429|50\d|timeout|aborted/i.test(e.message) || i >= pausen.length) throw new Error(e.message + ' bei ' + url.replace(API, '').slice(0, 70)); await warte(pausen[i]) }
    }
  };
  const alle = async (pfad, API_ = API) => {
    let j = await hole(`${API_}/${pfad}&limit=499`); if (j.total_count <= j.items.length) return j.items;
    const r = []; do { j = await hole(`${API_}/${pfad}&limit=1000${r.length ? '&offset=' + r.length : ''}`); r.push(...j.items); await warte(pausen.length ? 2 : 0) } while (j.items.length && r.length < j.total_count);
    return r;
  };
  const meldungen = await alle(`locations?${FELD}&exclude_source_uid=bnetza_api`), register = await alle(`locations?${FELD}&source_uid=bnetza_api`), tarife = [];
  for (const q of new Set(meldungen.map(l => l.source))) tarife.push(...await alle(`tariffs?source_uid=${q}`, API3));
  return { ...auswerten(stationen, meldungen, register, tarife, heute), zahl: [meldungen.length, register.length, tarife.length] };
}
