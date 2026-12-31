// Führt Standorte (daten.js) und Preise (preise.js) zusammen
{
  const D = window.DATEN, P = window.PREISE;
  for (const s of D.stations) {
    const p = P.einzeln[s.id] || P.betreiber[s.op] || {};
    s.pa = s.ac ? p.ac || null : null;
    s.pd = s.dc ? p.dc || null : null;
    s.src = s.pa || s.pd ? p.quelle || '' : '';
    s.sure = p.sicher ? 1 : 0;
  }
  const stufe = c => c.fee ? 2 : c.once ? 1 : 0;
  D.cards = [...P.karten].sort((a, b) => stufe(a) - stufe(b));
  const [j, m, t] = P.geprueft.split('-').map(Number);
  D.stand = `${String(t).padStart(2, '0')}.${String(m).padStart(2, '0')}.${j}`;
  D.alterTage = Math.max(0, Math.round((new Date().setHours(12, 0, 0, 0) - new Date(j, m - 1, t, 12)) / 864e5));
  D.hinweis = P.hinweis || '';
}
