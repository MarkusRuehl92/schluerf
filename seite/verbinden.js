// Führt Standorte (daten.js) und Preise (preise.json) zusammen.
// Reihenfolge: Meldung des Betreibers, Preis nur für diese Säule, Preis für den ganzen Betreiber.
{
  const D = window.DATEN, P = window.PREISE, G = P.gemeldet || {};
  D.stations.push(...(P.neu || []).filter(n => !D.stations.some(s => s.id === n.id)));
  const tage = am => am ? Math.max(0, Math.round((new Date().setHours(12, 0, 0, 0) - new Date(am + 'T12:00')) / 864e5)) : null;
  D.alt = am => { const t = tage(am); return t == null || t > 45 };
  D.tag = am => am ? am.split('-').reverse().join('.') : 'unbekannt';
  for (const s of D.stations) {
    const g = G[s.id], p = P.einzeln[s.id] || P.betreiber[s.op] || {}; s.info = {}; if (s.ac && s.ac[1] > 43) s.ac = [s.ac[0], 22]; /* Register nennt dort die Leistung der ganzen Säule */ s.live = g?.orte || []; s.hinweis = P.einzeln[s.id]?.hinweis || '';
    for (const [typ, feld] of [['ac', 'pa'], ['dc', 'pd']]) {
      s[feld] = null; if (!s[typ]) continue; // unsichere Preise zählen nicht
      if (g?.[typ] && g.sicher) { s[feld] = g[typ]; s.info[typ] = { quelle: 'vom Betreiber gemeldet', am: g.am, sicher: g.sicher, block: g.block?.[typ] || null, start: g.start?.[typ] || 0 } }
      else if (p[typ] && p.sicher) { s[feld] = p[typ]; s.info[typ] = { quelle: p.quelle, am: p.am, sicher: p.sicher, block: p.block?.[typ] || null, start: 0 } }
    }
  }
  const stufe = c => c.fee ? 2 : c.once ? 1 : 0;
  D.cards = [...P.karten].sort((a, b) => stufe(a) - stufe(b));
  D.stand = D.tag(P.geprueft); D.alterTage = tage(P.geprueft); D.hinweis = P.hinweis || '';
}
