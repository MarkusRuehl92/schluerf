// Lädt zuerst die aktuelle Preisdatei, dann die App
window.EIGENE_SEITE = true;
const FASSUNG = new URL(document.currentScript.src).search; // gleiche Fassung für alle Dateien, sonst mischt der Browser alt und neu
(async () => {
  try {
    const hol = async f => { const r = await fetch(f, { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status); return r.json() };
    [window.PREISE, window.AUTOS] = await Promise.all([hol('preise.json'), hol('autos.json')]);
    for (const f of ['autos.js', 'verbinden.js', 'rechner.js', 'app.js']) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = f + FASSUNG; s.onload = ok; s.onerror = no; document.body.append(s) });
  } catch (e) {
    const p = document.createElement('p'); p.style.padding = '20px'; p.textContent = 'Die Preise konnten nicht geladen werden. Prüfe deine Internetverbindung und lade die Seite neu.';
    document.querySelector('main').prepend(p);
  }
})();
