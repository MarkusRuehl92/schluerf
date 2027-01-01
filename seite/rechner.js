// Reine Rechenlogik, ohne Oberfläche. Die native App rechnet genauso.
const Rechner = (() => {
  // o: {von, bis, verlust in %, kW an der Säule}. Mit o.dauer (Minuten) zählt die Zeit statt „bis“.
  function ladung(car, o) {
    const kw = Math.max(1, Math.min(o.saeule, o.auto)), rest = 1 - o.verlust / 100;
    if (o.dauer) {
      const brutto = Math.min(car.net * (100 - o.von) / 100 / rest, kw * o.dauer / 60 / 1.05), netto = brutto * rest;
      return { netto, brutto, verlust: brutto - netto, kw, min: brutto / kw * 63, steht: o.dauer, bis: o.von + netto / car.net * 100 };
    }
    const netto = car.net * Math.max(0, o.bis - o.von) / 100;
    const brutto = netto / rest;
    const min = brutto / kw * 60 * 1.05; // 5 % Zuschlag, weil die Leistung gegen Ende sinkt
    return { netto, brutto, verlust: brutto - netto, kw, min, steht: min, bis: o.bis };
  }
  // Verbrauch je nach Außentemperatur, 1 = Jahresschnitt (10 °C). Gegenüber 20 °C sind das bei 0 °C rund 26 % mehr (ADAC 21 bis 30 %, Recurrent 28 %).
  const KURVE = [[-10, 1.29], [-5, 1.22], [0, 1.145], [5, 1.07], [10, 1], [15, .94], [20, .91], [25, .92], [30, .95], [35, 1]];
  function kalt(t) {
    if (t == null || !isFinite(t)) return 1;
    const i = KURVE.findIndex(p => t <= p[0]); if (i === 0) return KURVE[0][1]; if (i < 0) return KURVE.at(-1)[1];
    const [a, x] = KURVE[i - 1], [b, y] = KURVE[i]; return x + (y - x) * (t - a) / (b - a);
  }
  const kaltBenzin = t => 1 + (kalt(t) - 1) * .4; // Benzin steigt bei Kälte auch, aber deutlich weniger
  function block(b, min) {
    if (!b || min <= b[0]) return 0;
    const f = (min - b[0]) * b[1];
    return b[2] == null ? f : Math.min(f, b[2]);
  }
  // Preis einer Karte an einer Säule: [von, bis] oder null
  function kartenpreis(card, st, typ) {
    if (st.net === 'tesla') return null;
    const p = card.nets[st.net] || card.roam;
    return p ? p[typ] : null;
  }
  // Alle Bezahlwege, günstigster zuerst. Gerechnet wird mit dem oberen Preis.
  function wege(st, typ, L, cards, o) {
    const r = []; // stufe: 0 = kostenlos, 1 = Karte kostet einmalig, 2 = Grundgebühr
    const add = (id, name, p, fee, b, x) => {
      const bl = block(b && b[typ], L.steht), g = fee / Math.max(1, o.proMonat), start = x.start || 0;
      r.push({ id, name, p, strom: L.brutto * p[1], block: bl, grund: g, summe: L.brutto * p[1] + bl + g + start, ...x });
    };
    const e = o.preis && o.preis[st.id + typ], own = e && (e.p || e), info = st.info?.[typ] || {};
    const ad = own ? [own, own] : typ === 'ac' ? st.pa : st.pd;
    if (ad) add('adhoc', 'Ohne Karte', ad, 0, { [typ]: info.block }, { stufe: 0, sure: own ? 1 : info.sicher, own: !!own, am: own ? e.am : info.am, start: info.start, akt: own ? null : info.akt });
    for (const c of cards) {
      const p = c.eigen ? c.roam[typ] : kartenpreis(c, st, typ);
      if (!p) continue;
      const imNetz = !!c.nets[st.net];
      add(c.id, c.name, p, c.fee, imNetz && !c.blockOwn ? null : c.block, { card: c, stufe: c.fee ? 2 : c.once ? 1 : 0, bedingung: !!c.need, unsicher: st.net === 'small', sure: 1, akt: c.akt?.[st.net + typ] });
    }
    return r.sort((a, b) => a.summe - b.summe);
  }
  const km = (a, b, c, d) => {
    const p = Math.PI / 180, x = Math.sin((c - a) * p / 2) ** 2 + Math.cos(a * p) * Math.cos(c * p) * Math.sin((d - b) * p / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(x));
  };
  return { kalt, kaltBenzin, ladung, block, kartenpreis, wege, km };
})();
if (typeof module !== 'undefined') module.exports = Rechner;
