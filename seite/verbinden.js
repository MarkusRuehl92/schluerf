// Führt Standorte (daten.js) und Preise (preise.json) zusammen.
// Reihenfolge: Meldung des Betreibers, Preis nur für diese Säule, Preis für den ganzen Betreiber.
{
  const D = window.DATEN, P = window.PREISE, G = P.gemeldet || {};
  D.stations.push(...(P.neu || []).filter(n => !D.stations.some(s => s.id === n.id)));
  const tage = am => am ? Math.max(0, Math.round((new Date().setHours(12, 0, 0, 0) - new Date(am + 'T12:00')) / 864e5)) : null;
  D.alt = am => { const t = tage(am); return t == null || t > 45 };
  D.tag = am => am ? am.split('-').reverse().join('.') : 'unbekannt';
  // Manche Betreiber melden die Leistung einer Phase: 7 statt 22 kW. Ist es genau ein Drittel des Registers, gilt das Register.
  const jePhase = (kw, reg) => kw && reg && Math.abs(kw * 3 - reg) <= reg * .1 ? reg : kw;
  for (const s of D.stations) {
    const g = G[s.id], p = P.einzeln[s.id] || P.betreiber[s.op] || {}; s.info = {}; if (s.ac && s.ac[1] > 43) s.ac = [s.ac[0], 22]; /* Register nennt dort die Leistung der ganzen Säule */ s.live = g?.orte || []; s.aus = g?.sicher && g.aus || {};
    // Was der Betreiber selbst an Anschlüssen meldet, geht vor dem Register
    if (g?.sicher) for (const t of ['ac', 'dc']) if (g.punkte?.[t]) s[t] = [g.punkte[t][0], t === 'ac' ? Math.min(22, jePhase(g.punkte[t][1], s[t]?.[1]) || 22) : g.punkte[t][1] || s[t]?.[1] || 50];
    const frisch = P.betreiber[s.op]?.quelle?.startsWith('Anbieterseite') && tage(P.betreiber[s.op].am) <= 8 && !P.einzeln[s.id]; // eigene Preisseite des Anbieters, gerade gelesen s.hinweis = P.einzeln[s.id]?.hinweis || '';
    for (const [typ, feld] of [['ac', 'pa'], ['dc', 'pd']]) {
      s[feld] = null; if (!s[typ]) continue; // unsichere Preise zählen nicht
      if (frisch && p[typ]) { s[feld] = p[typ]; s.info[typ] = { quelle: p.quelle, am: p.am, sicher: 1, block: g?.block?.[typ] || null, start: g?.start?.[typ] || 0 } }
      else if (g?.[typ] && g.sicher) { s[feld] = g[typ]; s.info[typ] = { quelle: 'vom Betreiber gemeldet', am: g.am, sicher: g.sicher, block: g.block?.[typ] || null, start: g.start?.[typ] || 0, vor: g.vor?.[typ] } }
      else if (p[typ] && p.sicher) { s[feld] = p[typ]; s.info[typ] = { quelle: p.quelle, am: p.am, sicher: p.sicher, block: p.block?.[typ] || null, start: 0 } }
    }
  }
  // Aktionen gelten nur zwischen von und bis. „still“ = dauerhafte Preisänderung ab einem Tag, bis die Seite neu geprüft ist.
  const heute = new Date().toLocaleDateString('sv-SE'), trifft = (a, s) => (a.netz ? s.net === a.netz : s.op === a.op) && s[a.typ];
  D.aktionen = [];
  for (const a of P.aktionen || []) {
    const belegt = a.still || tage(a.ok || '2000-01-01') <= 3, an = belegt && a.von <= heute && (!a.bis || heute <= a.bis), wo = D.stations.filter(s => trifft(a, s));
    if (!a.still && belegt && wo.length && (!a.bis || heute <= a.bis)) D.aktionen.push({ ...a, an, wo });
    if (!an && a.danach) for (const s of wo) if (heute > a.bis && s[a.typ === 'ac' ? 'pa' : 'pd']?.[1] === a.preis) { s[a.typ === 'ac' ? 'pa' : 'pd'] = a.danach; s.info[a.typ].quelle = 'regulärer Preis, Aktion beendet' } // Betreiber melden das Ende oft verspätet
    if (!an) continue;
    for (const [id, preis] of Object.entries(a.karten || {})) {
      const c = P.karten.find(c => c.id === id); if (!c || a.still && c.am >= a.von) continue;
      (c.nets[a.netz] ??= {})[a.typ] = [preis, preis]; if (!a.still) (c.akt ??= {})[a.netz + a.typ] = a;
    }
    if (a.preis) for (const s of wo) { s[a.typ === 'ac' ? 'pa' : 'pd'] = [a.preis, a.preis]; s.info[a.typ] = { quelle: 'Aktionspreis', am: a.am, sicher: 1, block: s.info[a.typ]?.block || null, start: 0, akt: a } }
  }
  D.funde = P.funde || [];
  const jetzt = new Date(), tag = `${jetzt.getFullYear()}-${String(jetzt.getMonth() + 1).padStart(2, '0')}-${String(jetzt.getDate()).padStart(2, '0')}`;
  D.temp = P.wetter?.tage?.[tag] ?? null; // Vorhersage für heute, fehlt sie: Jahresschnitt
  D.sprit = P.sprit?.e10 && tage(P.sprit.am) <= 10 ? P.sprit.e10 : null; // zu alt: dann lieber kein Vergleich
  const stufe = c => c.fee ? 2 : c.once ? 1 : 0;
  D.cards = [...P.karten].sort((a, b) => stufe(a) - stufe(b));
  D.stand = D.tag(P.geprueft); D.alterTage = tage(P.geprueft); D.hinweis = P.hinweis || '';
}
