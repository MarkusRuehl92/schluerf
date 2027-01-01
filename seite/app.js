{
const D = window.DATEN; D.cars = Autos.bauen(window.AUTOS.autos); D.car = Object.values(D.cars)[0];
const  $ = i => document.getElementById(i), KEY = 'stromspatz1';
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const z = (n, d = 2) => n.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const eur = n => z(n) + ' €', zeit = m => { const t = Math.round(m); return t < 60 ? t + ' Min.' : Math.floor(t / 60) + ' Std.' + (t % 60 ? ' ' + String(t % 60).padStart(2, '0') + ' Min.' : '') };
const pr = p => p[0] === p[1] ? z(p[1]) + ' €/kWh' : z(p[0]) + ' bis ' + z(p[1]) + ' €/kWh';
const zahl = s => { const n = parseFloat(String(s).replace(',', '.')); return n > 0 ? n : 0 };
const S0 = { car: 'ev2', je: {}, tab: 'karte', auf: false, von: 20, bis: 80, zeit: false, dauer: 60, umweg: true, reg: '', q: '', sort: 'preis', ort: 'Amberg', typ: 'ac', nurM: false, fav: false, alle: false, meine: [], favs: [], preis: {}, eig: { n: '', a: '', d: '', f: '' }, vAC: 10, vDC: 5, kw: 11, use: D.car.use, nM: 4 };
let S = { ...S0 }, limit = 30, offen = null;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)) } catch (e) {} };

const orte = {};
for (const s of D.stations) (orte[s.city] ??= []).push(s);
for (const k in orte) { const a = orte[k]; orte[k] = [a.reduce((t, s) => t + s.lat, 0) / a.length, a.reduce((t, s) => t + s.lon, 0) / a.length] }
Object.assign(orte, { Amberg: [49.4454, 11.8583], Hirschau: [49.5437, 11.9463], 'Weiden i.d.OPf.': [49.6768, 12.1561], 'Weiden-Rothenstadt': [49.6353, 12.142] });

const karten = () => {
  const e = S.eig, a = zahl(e.a), d = zahl(e.d);
  return (a || d) ? [...D.cards, { id: 'eigen', eigen: 1, name: e.n || 'Eigene Karte', fee: zahl(e.f), nets: {}, roam: { ac: a ? [a, a] : null, dc: d ? [d, d] : null }, blockOwn: true, block: null, note: 'Von dir eingetragen.', need: '', url: '' }] : D.cards;
};
const hat = id => id === 'eigen' || S.meine.includes(id);
const kwText = k => z(k, 1).replace(',0', '') + ' kW';
// Einphasige Autos nutzen nur eine von drei Phasen: 22 kW ergeben 7,4 kW (32 A), 11 kW ergeben 3,7 kW (16 A)
const anSaeule = kw => Autos.anSaeule(kw, D.car.phasen);
const lad = (s, typ) => Rechner.ladung(D.car, { von: S.von, bis: S.bis, dauer: S.zeit ? S.dauer : 0, verlust: typ === 'ac' ? S.vAC : S.vDC, saeule: typ === 'ac' ? anSaeule(s ? s[typ][1] : 22) : s ? s[typ][1] : 100, auto: typ === 'ac' ? S.kw : D.car.dcKw });
// Kostenlose Tarife zuerst; eigene Karten zählen wie kostenlose, weil sie schon da sind
const rang = w => hat(w.id) ? 0 : w.stufe, vor = (a, b) => rang(a) - rang(b) || a.summe - b.summe;
// Ampel nach Preis je kWh einschließlich Blockier- und Grundgebühr
const GRENZE = { ac: [.45, .55], dc: [.50, .65] };
const ampel = (w, L, typ) => { if (!w) return 'x'; const p = w.summe / L.brutto; return p <= GRENZE[typ][0] + 1e-9 ? 'g' : p <= GRENZE[typ][1] + 1e-9 ? 'm' : 'r' };
// Verbrauch heute: Richtwert des Autos je nach Außentemperatur. Selbst eingetragene Werte gelten unverändert.
const eigen = () => S.use !== D.car.use, verbrauch = () => eigen() ? S.use : S.use * Rechner.kalt(D.temp), grad = () => eigen() || D.temp == null ? '' : ` bei ${z(D.temp, 0).replace('-', '−')}\u00a0°C`;
// Nur bei Plug-in-Hybriden: Strom je 100 km gegen Benzin mit leerem Akku. Der Spritpreis läuft im Hintergrund mit.
const benzin = (w, L) => { const c = D.car; if (!c.hybrid || !c.leer || !D.sprit || !w) return null; const strom = w.summe / L.netto * verbrauch(), b = c.leer * D.sprit * (eigen() ? 1 : Rechner.kaltBenzin(D.temp)), d = b - strom; return { d, art: Math.abs(d) < b * .05 ? 'gleich' : d > 0 ? 'laden' : 'benzin' } };
const benzinText = v => v.art === 'laden' ? `Laden lohnt sich: etwa ${eur(v.d)} je 100 km günstiger als Benzin` : v.art === 'gleich' ? 'Laden und Benzin kosten hier etwa gleich viel' : `Lohnt sich nicht: Benzin ist etwa ${eur(-v.d)} je 100 km günstiger`;
const AMPEL = { g: 'günstig', m: 'mittel', r: 'teuer', x: 'offen' };
// Fahrt vom eigenen Standort hin und zurück: Luftlinie mal 1,3, Strom zum Preis dieser Säule
const HIER = 'Mein Standort', da = () => S.umweg && S.ort === HIER && !!orte[HIER];
const fahrt = (km, b) => { if (!da() || !b) return null; const w = km * 2.6; return { km: w, eur: w * verbrauch() / 100 / (1 - S.vAC / 100) * b.p[1] } };
const ziel = () => S.zeit ? `${zeit(S.dauer)} Laden` : `${S.von} auf ${S.bis} %`;
// Ohne belegten Preis bleibt eine Säule ausgeblendet, bis man selbst einen einträgt oder „Auch ohne Preis“ wählt
const mitPreis = (s, typ) => Rechner.wege(s, typ, lad(s, typ), karten(), { proMonat: S.nM, preis: S.preis }).some(w => !w.unsicher && (w.id === 'adhoc' || hat(w.id) || !w.bedingung));
const nutzbar = s => !s.aus[S.typ] && mitPreis(s, S.typ); // belegter Preis und nicht seit Tagen außer Betrieb
const zeigen = s => s[S.typ] && (S.alle || S.favs.includes(s.id) || nutzbar(s));
function best(s, typ) {
  const L = lad(s, typ), all = Rechner.wege(s, typ, L, karten(), { proMonat: S.nM, preis: S.preis });
  const ok = all.filter(w => !w.unsicher && (w.id === 'adhoc' || hat(w.id) || (!S.nurM && !w.bedingung)));
  ok.sort(vor);
  return { L, all, b: ok[0] || null };
}

function autoWahl() {
  // Bis vier Autos als Knöpfe, danach als Auswahlliste nach Marke
  const alle = Object.entries(D.cars), knopf = alle.length <= 4; $('autos').hidden = !knopf; $('autoS').hidden = knopf;
  if (knopf) $('autos').innerHTML = alle.map(([k, c]) => `<button data-c="${esc(k)}" aria-pressed="${k === S.car}">${esc(c.name)}</button>`).join('');
  else { $('autoS').innerHTML = [...new Set(alle.map(x => x[1].marke))].sort((a, b) => a.localeCompare(b, 'de')).map(m => `<optgroup label="${esc(m)}">${alle.filter(x => x[1].marke === m).map(([k, c]) => `<option value="${esc(k)}">${esc(c.lang)}</option>`).join('')}</optgroup>`).join(''); $('autoS').value = S.car }
  $('kw').innerHTML = D.car.kw.map(([w, t]) => `<button data-kw="${w}" aria-pressed="${w === S.kw}">${esc(t)}</button>`).join(''); $('kwI').textContent = D.car.kwInfo; $('use').value = S.use;
  $('autoN').textContent = D.car.lang; $('autoI').innerHTML = esc(D.car.info) + ' Quellen: ' + D.car.quellen.map(q => q.url ? `<a href="${esc(q.url)}" target="_blank" rel="noopener">${esc(q.titel)}</a>` : esc(q.titel)).join(', ') + '.'; $('vDC').parentElement.hidden = $('typ').parentElement.hidden = $('typK').hidden = !D.car.dcKw;
}
// Jedes Auto merkt sich Akkustand, Verbrauch und Lader selbst
function nimmAuto(k) {
  if (k === S.car) return;
  S.je = { ...S.je, [S.car]: { von: S.von, bis: S.bis, use: S.use, kw: S.kw } }; S.car = k; D.car = D.cars[k];
  const c = D.car; Object.assign(S, { von: c.von, bis: c.bis, use: c.use, kw: c.kw[0][0] }, S.je[k]); if (!c.dcKw) S.typ = 'ac';
  $('typ').value = S.typ; limit = 30; autoWahl(); alles();
}
$('autoS').onchange = e => nimmAuto(e.target.value);
$('autos').onclick = e => { const k = e.target.dataset.c; if (k) nimmAuto(k) };
function kopf() {
  const L = lad(null, 'ac');
  $('von').value = S.von; $('bis').value = S.bis; $('vonT').textContent = S.von + ' %'; $('bisL').firstChild.textContent = S.zeit ? 'Ich lade ' : 'Laden bis '; $('bisT').textContent = S.zeit ? zeit(S.dauer) : S.bis + ' %'; $('bis').hidden = S.zeit; $('dauer').hidden = !S.zeit; $('dauer').value = S.dauer; $('mAkku').setAttribute('aria-pressed', !S.zeit); $('mZeit').setAttribute('aria-pressed', S.zeit);
  $('lade').firstElementChild.textContent = S.auf ? 'Einklappen' : S.zeit ? `${S.von} % + ${zeit(S.dauer)}` : `Akku ${S.von} → ${S.bis} %`; $('lade').setAttribute('aria-expanded', S.auf); $('lb').classList.toggle('auf', S.auf);
  $('old').style.width = `calc((100% - 10px) * ${S.von / 100})`;
  $('new').style.cssText = `left:calc(5px + (100% - 10px) * ${S.von / 100});width:calc((100% - 10px) * ${(L.bis - S.von) / 100})`;
  $('kwh').firstElementChild.textContent = '+ ' + z(L.netto, 1) + ' kWh' + (S.zeit ? ` = ${Math.round(L.bis)} %` : '');
  $('sum').innerHTML = `<div><b>${z(L.brutto, 1)} kWh</b>bezahlst du (AC)</div><div><b>${z(L.verlust, 1)} kWh</b>gehen verloren</div><div><b>${Math.round(L.netto / verbrauch() * 100)} km</b>${D.car.hybrid ? 'elektrisch mehr' : 'mehr Reichweite'}${grad()}</div>`;
  // Nach Zeit zählt die Leistung: dazusagen, womit gerechnet wird, und was an schwächeren Säulen herauskommt
  if (S.zeit) { const k = anSaeule(11), M = lad({ ac: [1, 11] }, 'ac'); $('sum').innerHTML += `<div class="ganz">Mit ${kwText(L.kw)}${k < S.kw - .05 ? ` an einer Säule mit 22 kW. An 11 kW lädt er mit ${kwText(M.kw)}: + ${z(M.netto, 1)} kWh` : ''}</div>` }
}
const reihe = (a, b) => (a.b ? 0 : 1) - (b.b ? 0 : 1) || (a.b ? rang(a.b) - rang(b.b) || (a.b.summe + (a.f?.eur || 0)) / a.L.brutto - (b.b.summe + (b.f?.eur || 0)) / b.L.brutto : 0) || a.km - b.km;
const blick = (s, o) => { const km = Rechner.km(o[0], o[1], s.lat, s.lon), r = best(s, S.typ); return { s, km, f: fahrt(km, r.b), ...r } };
function treffer() {
  const q = S.q.trim().toLowerCase(), o = orte[S.ort] || orte.Amberg;
  return D.stations.filter(s => zeigen(s) && (!S.reg || s.reg.includes(S.reg)) && (!S.fav || S.favs.includes(s.id)) && (!q || (s.op + ' ' + s.spot + ' ' + s.street + ' ' + s.zip + ' ' + s.city).toLowerCase().includes(q)))
    .map(s => blick(s, o)).sort((a, b) => S.sort === 'weg' ? a.km - b.km : reihe(a, b));
}
const stand0 = w => w.card ? w.card.eigen ? null : w.card.am : w.am, veraltet = w => !w.own && !w.card?.eigen && D.alt(stand0(w));
const ohnePreis = i => { const n = D.stations.filter(s => s[S.typ] && !S.favs.includes(s.id) && !nutzbar(s)).length; $(i).hidden = !n; $(i).textContent = i === 'alleK' ? `+ ${n} offen` : `Auch ohne Preis (${n})`; $(i).setAttribute('aria-label', `Auch ${n} Säulen ohne Preis oder außer Betrieb zeigen`); $(i).setAttribute('aria-pressed', S.alle) };
function liste() {
  $('reg').innerHTML = [['', 'Alle'], ['Amberg', 'Amberg'], ['Hirschau', 'Hirschau'], ['Weiden', 'Weiden']].map(([k, t]) => `<button data-r="${k}" aria-pressed="${S.reg === k}">${t}</button>`).join('');
  $('nurM').setAttribute('aria-pressed', S.nurM); $('fav').setAttribute('aria-pressed', S.fav); ohnePreis('alle'); $('umweg').hidden = S.ort !== HIER || !orte[HIER]; $('umweg').setAttribute('aria-pressed', S.umweg);
  const an = S.nurM + S.fav + S.alle + (S.sort !== S0.sort) + (S.typ !== 'ac'); $('filt').textContent = an ? `Filter (${an})` : 'Filter';
  const T = treffer(), P = T.filter(t => t.b).length;
  $('cnt').textContent = T.length ? `${T.length} ${T.length === 1 ? 'Standort' : 'Standorte'}${P < T.length ? `, ${P} mit Preis` : ''}. Kosten für ${ziel()}.${da() ? ' Sortiert mit Hin- und Rückfahrt.' : ''}` : S.fav ? 'Noch keine Favoriten. Öffne eine Säule und merke sie dir.' : S.alle ? 'Nichts gefunden. Ändere Suche oder Filter.' : 'Nichts gefunden. Ändere die Suche oder wähle „Auch ohne Preis“.';
  $('list').innerHTML = T.slice(0, limit).map(({ s, km, b, L, f }) => `<li><button data-s="${esc(s.id)}"><span><strong>${esc(s.op)}</strong><br><span class="s">${esc(s.street)}, ${esc(s.city)}</span><br><span class="dim s n">${z(s[S.typ][1], 0)} kW · ${z(km, 1)} km · ${S.zeit ? `+ ${z(L.netto, 1)} kWh, ${Math.round(L.bis)} %` : zeit(L.min)}</span>${f ? `<br><span class="dim s n">+ ${eur(f.eur)} Fahrt, ${z(f.km, 0)} km hin und zurück</span>` : ''}${s.aus[S.typ] ? `<br><span class="s"><b>Außer Betrieb seit ${D.tag(s.aus[S.typ])}</b></span>` : ''}${jetztAkt(s).slice(0, 1).map(x => `<br><span class="s n blauT">Aktion heute: ${esc(aktText(x))}</span>`).join('')}</span>
  <span class="pr n">${b ? `<b class="a ${ampel(b, L, S.typ)}">${b.p[0] !== b.p[1] ? 'bis ' : ''}${eur(b.summe)}</b><span class="vh">${AMPEL[ampel(b, L, S.typ)]}</span><span class="dim s">${pr(b.p)}</span><br><span class="s tag">${esc(b.name)}</span>${benzin(b, L)?.art === 'benzin' ? '<br><span class="s warn">Benzin günstiger</span>' : ''}${b.own ? '<br><span class="dim s">von dir</span>' : b.sure ? '' : '<br><span class="s warn">Preis unsicher</span>'}${veraltet(b) ? `<br><span class="s warn">Stand ${D.tag(stand0(b))}</span>` : ''}` : '<span class="dim s">Preis nicht bekannt</span>'}</span></button></li>`).join('');
  $('mehr').hidden = T.length <= limit;
}
function kartenliste() {
  const L = lad(null, 'ac');
  const kopfz = ['Kostenlos', 'Karte kostet einmalig', 'Mit Grundgebühr']; let st = -1;
  $('cards').innerHTML = D.cards.map(c => {
    const t = c.fee ? 2 : c.once ? 1 : 0, h = t === st ? '' : `<h3 style="margin:${t ? 24 : 6}px 0 8px">${kopfz[st = t]}</h3>`;
    const e = Object.values(c.nets), a = e.map(x => x.ac).concat(c.roam ? [c.roam.ac] : []).filter(Boolean), lo = Math.min(...a.map(x => x[0])), hi = Math.max(...a.map(x => x[1]));
    return `${h}<div class="k"><input type="checkbox" id="c-${c.id}" data-c="${c.id}" ${S.meine.includes(c.id) ? 'checked' : ''}><div><label for="c-${c.id}"><strong>${esc(c.name)}</strong></label><div class="n">${a.length ? 'AC ' + pr([lo, hi]) : 'AC-Preis nur in der App'} · ${c.fee ? eur(c.fee) + ' im Monat' : 'keine Grundgebühr'}</div>${c.need ? `<div class="s">Voraussetzung: ${esc(c.need)}</div>` : ''}<details><summary>Mehr</summary><div class="dim s">${esc(c.note)} Preis vom ${D.tag(c.am)}.${c.block ? ` Blockiergebühr ab ${c.block.ac[0]} Min. AC: ${z(c.block.ac[1])} €/Min.${c.block.ac[2] ? ', höchstens ' + z(c.block.ac[2], 0) + ' €' : ''}.` : ''}${c.url ? ` <a href="${esc(c.url)}" target="_blank" rel="noopener">Tarifseite</a>` : ''}</div></details></div></div>`;
  }).join('');
}
function auto() {
  const a = lad(null, 'ac'), v = Rechner.ladung(D.car, { von: 0, bis: 100, verlust: S.vAC, saeule: anSaeule(11), auto: S.kw });
  const r = (t, w) => `<div class="row n"><span>${t}</span><b>${w}</b></div>`;
  $('akku').innerHTML = r(`Strom für ${ziel()}`, z(a.brutto, 1) + ' kWh') + [11, 22].map(k => r(`Dauer an ${k} kW`, zeit(lad({ ac: [1, k] }, 'ac').min))).join('') + r(grad() ? `${D.car.hybrid ? 'Elektrisch' : 'Reichweite'} heute${grad()}, voll` : `${D.car.hybrid ? 'Elektrisch' : 'Reichweite'}, voller Akku`, Math.round(D.car.net / verbrauch() * 100) + ' km');
  $('akku2').innerHTML = (grad() ? r(`Verbrauch heute${grad()}`, z(verbrauch(), 1) + ' kWh/100 km') + r('Verbrauch im Jahresschnitt', z(S.use, 1) + ' kWh/100 km') + r('Reichweite im Jahresschnitt', Math.round(D.car.net / S.use * 100) + ' km') : '') + r('Akku brutto (eingebaut)', z(D.car.gross, 1) + ' kWh') + r(D.car.netSicher ? 'Akku netto (nutzbar)' : 'Akku netto (nutzbar, Schätzung)', z(D.car.net, 1) + ' kWh') + r('Strom ab Säule für 0 auf 100 %', z(v.brutto, 1) + ' kWh') + (S.von === 0 && S.bis === 100 && !S.zeit ? '' : r(`Strom ab Säule für ${ziel()}`, z(a.brutto, 1) + ' kWh')) + r(`Davon im Akku`, z(a.netto, 1) + ' kWh') + [11, 22].map(k => { const L = lad({ ac: [1, k] }, 'ac'); return r(`An ${k} kW: lädt mit ${kwText(Math.min(S.kw, anSaeule(k)))}`, zeit(L.min)) }).join('');
}
// Ob gerade etwas frei ist, fragt die App beim Öffnen einer Säule live bei MobiData BW ab
const API = 'https://api.mobidata-bw.de/ocpdb/api/public'; let quellen = null, quellenAm = 0;
const hole = u => fetch(API + u, { cache: 'no-store', signal: AbortSignal.timeout(9000) }).then(r => { if (!r.ok) throw 0; return r.json() });
const LADEN = ['lidl', 'kaufland', 'aldi'];
// Live-Belegung: für jede Anschlussart der Säule eine eigene Zeile, damit sie zu „1 × AC · 1 × DC“ darüber passt
async function belegung(s) {
  const arten = ['ac', 'dc'].filter(t => s[t]), zeile = {}; let um = '';
  const zeigen = () => {
    if (offen !== s.id || !$('frei') || !arten.some(t => zeile[t])) return;
    $('frei').hidden = false; $('frei').innerHTML = arten.map(t => { const [text, f] = zeile[t] || ['keine Live-Meldung', 'x']; return `<span class="n frei a ${f}"><b>${t.toUpperCase()}:</b> ${esc(text)}</span>` }).join('') + (um ? `<span class="dim s n">Abgefragt um ${um} Uhr, wird jede Minute erneuert</span>` : '');
  };
  for (const t of arten) if (s.aus[t]) zeile[t] = [`laut Betreiber seit ${D.tag(s.aus[t])} außer Betrieb`, 'r'];
  if ($('frei')?.hidden) zeigen();
  if (!window.EIGENE_SEITE || !s.live.length) return;
  try {
    if (Date.now() - quellenAm > 3e5) { quellen = null; quellenAm = Date.now() } // höchstens alle 5 Minuten neu
    quellen ??= hole('/v1/sources').catch(() => { quellen = null; return { items: [] } });
    const [q, ...o] = await Promise.all([quellen, ...s.live.slice(0, 4).map(i => hole('/ocpi/2.2/locations/' + encodeURIComponent(i)))]), jetzt = Date.now();
    const am = Math.min(...o.map(l => new Date(q.items.find(x => x.uid === l.source)?.realtime_data_updated_at || NaN))), p = { ac: new Map(), dc: new Map() };
    for (const l of o) for (const e of l.evses || []) {
      const c = (e.connectors || []).filter(c => c.standard !== 'CHADEMO'); // passt an keines der Autos
      if (c.length && e.status !== 'REMOVED') p[c.some(c => !/^AC/.test(c.power_type)) ? 'dc' : 'ac'].set(e.evse_id || e.uid, [e.status, +new Date(e.last_updated || l.last_updated)]);
    }
    for (const t of arten) {
      if (s.aus[t]) continue;
      const v = [...p[t].values()], n = k => v.filter(x => k.includes(x[0])).length, frei = n(['AVAILABLE']), zu = n(['CHARGING', 'BLOCKED', 'RESERVED']), defekt = n(['OUTOFORDER']), aus = n(['INOPERATIVE']), neu = Math.max(...v.map(x => x[1]));
      if (!(frei + zu + defekt + aus) || jetzt - neu > 14 * 864e5) continue; // zwei Wochen ohne Änderung: keine brauchbare Live-Meldung
      // „lädt“ seit über 12 Stunden heißt: Der Betreiber hat länger nichts gemeldet
      const alt = !(jetzt - am < 36e5) || v.some(x => x[0] === 'CHARGING' && jetzt - x[1] > 432e5), uhr = new Date(neu).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      const ende = alt ? ` (zuletzt gemeldet ${uhr} Uhr)` : '';
      if (aus === v.length) { zeile[t] = [(LADEN.includes(s.net) ? 'gerade abgeschaltet, vermutlich hat der Markt zu' : 'gerade nicht in Betrieb') + ende, 'x']; continue }
      const teile = [`${frei} von ${v.length}${v.length !== s[t][0] ? ' gemeldeten' : ''} frei`]; if (zu) teile.push(`${zu} belegt`); if (defekt) teile.push(`${defekt} gestört`); if (aus) teile.push(`${aus} abgeschaltet`);
      zeile[t] = [teile.join(', ') + ende, alt ? 'x' : frei ? 'g' : 'r'];
    }
    um = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    zeigen();
  } catch (e) {} // ohne Live-Daten bleibt die Zeile einfach weg
}
// Solange eine Säule offen ist, jede Minute neu fragen, und sofort, wenn man zur App zurückkommt
const nochmal = () => { const s = offen && !document.hidden && D.stations.find(s => s.id === offen); if (s) belegung(s) };
setInterval(nochmal, 60000); document.addEventListener('visibilitychange', nochmal);
// Aktionen: geprüfte mit Zeitraum, gemeldete Preissenkungen und Schlagzeilen, die das Programm selbst findet
const kurz = d => D.tag(d).slice(0, 6), wann = a => !a.an ? `ab ${kurz(a.von)}` + (a.bis ? ` bis ${D.tag(a.bis)}` : '') : a.bis ? `noch bis ${D.tag(a.bis)}` : '';
const aktBox = a => `<h3>${esc(a.titel)}</h3><p class="s"><b>${wann(a)}</b>. ${esc(a.text)}${a.ok ? ` Beim Anbieter bestätigt am ${D.tag(a.ok)}.` : ''}${a.url ? ` <a href="${esc(a.url)}" target="_blank" rel="noopener">Quelle</a>` : ''}</p>`;
// Wer nicht mit DC laden kann, sieht auch keine DC-Aktionen
const meineAkt = () => D.aktionen.filter(a => a.typ === 'ac' || D.car.dcKw);
const beiSaeule = (s, typ) => meineAkt().filter(a => a.wo.includes(s) && (!typ || a.typ === typ));
const gesenkt = () => D.stations.flatMap(s => ['ac', 'dc'].filter(t => (t === 'ac' || D.car.dcKw) && s.info[t]?.vor && !beiSaeule(s, t).length).map(t => [s, t, s.info[t].vor]));
const aktZahl = () => meineAkt().filter(a => a.an).length + gesenkt().length;
function aktionen() {
  offen = null; const knopf = (s, t) => `<button class="btn s" data-s="${esc(s.id)}" data-ty="${t}">${esc(s.op)}, ${esc(s.street)}, ${esc(s.city)}</button>`, g = gesenkt(), A = [...meineAkt()].sort((a, b) => b.an - a.an || (a.bis || '9').localeCompare(b.bis || '9'));
  $('dlg').innerHTML = `<div class="dh"><h2 id="dt">Aktionen</h2><button id="zu">Schließen</button></div><div class="db">
  ${A.map(a => `<div class="akt">${aktBox(a)}${a.wo.slice(0, 6).map(s => knopf(s, a.typ)).join('')}</div>`).join('')}${g.map(([s, t, v]) => `<div class="akt"><h3>Preis gesunken: ${z(s.info[t] && (t === 'ac' ? s.pa : s.pd)[1])} statt ${z(v[0])} €/kWh</h3><p class="s">${t.toUpperCase()} ohne Karte, vom Betreiber gemeldet, seit ${D.tag(v[1])}.</p>${knopf(s, t)}</div>`).join('')}${A.length || g.length ? '' : `<p>${D.car.dcKw || !D.aktionen.length ? 'Gerade ist keine Aktion an euren Säulen bekannt.' : 'Gerade gibt es nur Aktionen für DC. Damit kann dieses Auto nicht laden.'}</p>`}
  <h3 style="margin:20px 0 6px">Neue Meldungen, noch nicht eingerechnet</h3><p class="dim s">Das Programm liest täglich Nachrichten zu Ladepreisen. Ob eine Aktion an eurer Säule gilt, steht im Artikel.</p>${D.funde.length ? `<ul class="i s">${D.funde.map(f => `<li><a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.titel)}</a> <span class="dim">${esc(f.quelle)}, ${D.tag(f.am)}</span></li>`).join('')}</ul>` : '<p class="s" style="margin-top:8px">Zurzeit nichts gefunden.</p>'}</div>`;
  if (!$('dlg').open) $('dlg').showModal(); $('dlg').scrollTop = 0; $('zu').onclick = () => $('dlg').close();
  $('dlg').querySelectorAll('[data-s]').forEach(b => b.onclick = () => { detail(b.dataset.s, b.dataset.ty); $('dlg').scrollTop = 0 });
}
$('akt').onclick = $('aktK').onclick = aktionen;
// Was heute an einer Säule gilt, das günstigste zuerst: [{typ, preis, text}]
const jetztAkt = s => [...beiSaeule(s).filter(a => a.an).map(a => {
  const k = Object.entries(a.karten || {}).filter(([id]) => hat(id) || !D.cards.find(c => c.id === id)?.need).map(x => x[1]);
  return { typ: a.typ, preis: a.preis ?? (k.length ? Math.min(...k) : null), text: a.kurz || 'Bonus' };
}), ...gesenkt().filter(g => g[0] === s).map(([, t]) => ({ typ: t, preis: (t === 'ac' ? s.pa : s.pd)[1], text: '' }))].sort((a, b) => (a.preis ?? 9) - (b.preis ?? 9));
const aktText = x => x.preis != null ? `${z(x.preis)} € ${x.typ.toUpperCase()}` : x.text;
function detail(id, tw) {
  const s = D.stations.find(x => x.id === id); if (!s) return; offen = id;
  const typ = s[tw] ? tw : s[S.typ] ? S.typ : s.ac ? 'ac' : 'dc', { L, all, b } = best(s, typ), g = S.nurM ? all.filter(w => w.id === 'adhoc' || hat(w.id)) : all;
  const mein = g.filter(w => w.id === 'adhoc' || hat(w.id)), v = benzin(b, L), oben = b && b.id !== 'adhoc' && !hat(b.id) ? b : null, rest = g.filter(w => w !== oben && w.id !== 'adhoc' && !hat(w.id)), gratis = rest.filter(w => !w.stufe), kostet = rest.filter(w => w.stufe), f = S.favs.includes(id), i = s.info[typ], e = S.preis[id + typ], weg = orte[HIER] ? fahrt(Rechner.km(...orte[HIER], s.lat, s.lon), b) : null;
  const zeile = w => `<div class="op ${w === b ? 'b' : ''} n"><span>${esc(w.name)}${w === b ? ' <span class="tag">Empfehlung</span>' : ''}${w.akt ? ` <span class="tag">Aktion${w.akt.bis ? ' bis ' + kurz(w.akt.bis) : ''}</span>` : ''}</span><b class="a ${ampel(w, L, typ)}">${w.p[0] !== w.p[1] ? 'bis ' : ''}${eur(w.summe)}</b><span class="dim s">${pr(w.p)}${w.start ? ` · ${eur(w.start)} Startgebühr` : ''}${w.block ? ` · ${eur(w.block)} Blockiergebühr` : ''}${w.grund ? ` · ${eur(w.grund)} Grundgebühr-Anteil` : ''}${w.card?.once && !hat(w.id) ? ` · Karte einmalig ${eur(w.card.once)}` : ''}${w.own ? ' · von dir eingetragen' : w.id === 'adhoc' && !w.sure ? ' · <span class="warn">unsicher</span>' : ''}${veraltet(w) ? ` · <span class="warn">Stand ${D.tag(stand0(w))}</span>` : ''}${w.bedingung && !hat(w.id) ? ` · nur mit: ${esc(w.card.need)}` : ''}</span>${w === b ? `<span class="dim s" style="text-align:right">${z(w.summe / L.netto * verbrauch())} €/100 km</span>` : ''}</div>`;
  $('dlg').innerHTML = `<div class="dh"><div><h2 id="dt">${esc(s.op)}</h2><div>${esc(s.street)}, ${esc(s.zip)} ${esc(s.city)}</div>${s.spot ? `<div class="s">${esc(s.spot)}</div>` : ''}</div><button id="zu">Schließen</button></div><div class="db">
  <p class="n">${s.ac ? `${s.ac[0]} × AC bis ${z(s.ac[1], 0)} kW` : ''}${s.ac && s.dc ? ' · ' : ''}${s.dc ? `${s.dc[0]} × DC bis ${z(s.dc[1], 0)} kW` : ''}${s.open ? ' · ' + (s.open === '24/7' ? 'rund um die Uhr' : esc(s.open)) : ''}</p>
  <div class="go"><a href="https://maps.apple.com/?daddr=${s.lat},${s.lon}&amp;dirflg=d" target="_blank" rel="noopener">Route</a><button class="btn" id="fv" aria-pressed="${f}">${f ? 'Gemerkt' : 'Merken'}</button>${S.tab === 'karte' ? '' : '<button class="btn" id="zk">Auf Karte</button>'}</div>
  ${beiSaeule(s).map(a => `<div class="akt">${aktBox(a)}</div>`).join('')}${i?.vor && !beiSaeule(s, typ).length ? `<div class="akt"><h3>Preis gesunken</h3><p class="s">${typ.toUpperCase()} ohne Karte vorher ${z(i.vor[0])} €/kWh, günstiger seit ${D.tag(i.vor[1])}.</p></div>` : ''}<div id="frei" role="status" hidden></div><h3>${S.zeit ? ziel() : `${S.von} auf ${S.bis} %`} mit ${typ.toUpperCase()}</h3><p class="n s" style="margin:4px 0 12px">${z(L.brutto, 1)} kWh ab Säule, ${z(L.netto, 1)} kWh im Akku${S.zeit ? ` (${Math.round(L.bis)} %)` : `, ${zeit(L.min)}`} mit ${kwText(L.kw)}${weg ? `<br>Dazu etwa ${eur(weg.eur)} für ${z(weg.km, 0)} km Hin- und Rückfahrt` : ''}</p>
  ${oben ? zeile(oben) + '<p class="dim s" style="margin:6px 0">Ob die Karte hier geht, zeigt die App des Anbieters.</p>' : ''}${mein.map(zeile).join('') || '<p class="dim">Kein Preis ohne Karte bekannt.</p>'}${v ? `<p class="lohnt n">${benzinText(v)}</p>` : ''}${s.hinweis ? `<p class="s" style="margin-top:8px">${esc(s.hinweis)}</p>` : ''}${!i && !e && s.zahl ? `<p class="s" style="margin-top:8px">Laut Register: ${s.zahl.map(esc).join(', ')}${s.kunden ? ', nur für Kunden' : ''}.</p>` : ''}${!i && !e && s.op === 'Privater Anbieter' ? '<p class="s" style="margin-top:8px">Privater Stellplatz. Frag vorher, ob du dort laden darfst.</p>' : ''}
  <div class="stand"><span class="dim s">${e ? `Von dir eingetragen${e.am ? ' am ' + D.tag(e.am) : ''}.` : i ? `Preis ohne Karte: ${esc(i.quelle)}${i.quelle.includes(D.tag(i.am)) ? '' : ', Stand ' + D.tag(i.am)}.` : ''}</span><button class="link" id="falsch" aria-expanded="false">${i || e ? 'Preis stimmt nicht?' : 'Preis eintragen'}</button></div>
  <form id="ef" hidden><label class="s" for="ep">Was zeigt die Säule ohne Karte? ${typ.toUpperCase()} in €/kWh</label><div><input class="in" id="ep" inputmode="decimal" placeholder="z. B. 0,49" value="${e ? z(e.p || e) : ''}"><button class="btn">Speichern</button>${e ? '<button type="button" class="btn" id="weg">Zurücksetzen</button>' : ''}</div><p class="s" id="em" role="status"></p></form>${rest.length ? `<details><summary>${oben ? 'Weitere Karten und Apps' : 'Mit Karten und Apps'} (${rest.length})</summary><div><p class="dim s" style="margin-bottom:8px">Preise laut Tarif. Ob die Karte an dieser Säule geht, zeigt die App des Anbieters.</p>${s.net === 'small' ? '<p class="warn s" style="margin-bottom:8px">Bei kleinen Betreibern ist nicht bestätigt, dass diese Karten funktionieren.</p>' : ''}${gratis.length ? `<h3>Kostenlos</h3>${gratis.map(zeile).join('')}` : ''}${kostet.length ? `<h3 style="margin:18px 0 0">Kostenpflichtig</h3>${kostet.map(zeile).join('')}` : ''}</div></details>` : ''}${s.net === 'tesla' ? '<p class="s" style="margin-top:10px">Hier zahlst du über die Tesla-App. Fremde Karten gehen nicht.</p>' : ''}
<p class="dim s" style="margin-top:18px">Eigene Preise bleiben nur auf diesem Gerät. Entscheidend ist der Preis, den Säule oder App vor dem Start anzeigen.</p></div>`;
  if (!$('dlg').open) $('dlg').showModal();
  $('zu').onclick = () => $('dlg').close();
  if ($('zk')) $('zk').onclick = () => { $('dlg').close(); folge(false); if (s[typ]) S.typ = $('typ').value = typ; S.tab = 'karte'; alles(); M.setView([s.lat, s.lon], 14.5) };
  $('fv').onclick = () => { S.favs = f ? S.favs.filter(x => x !== id) : [...S.favs, id]; alles(); detail(id, typ) };
  $('falsch').onclick = () => { $('ef').hidden = !$('ef').hidden; $('falsch').setAttribute('aria-expanded', !$('ef').hidden); if (!$('ef').hidden) $('ep').focus() };
  $('ef').onsubmit = ev => {
    ev.preventDefault(); const v = zahl($('ep').value);
    if (!(v >= .05 && v <= 2)) { $('em').textContent = 'Bitte einen Preis zwischen 0,05 und 2,00 € eintragen.'; return }
    S.preis[id + typ] = { p: v, am: new Date().toLocaleDateString('sv-SE') }; alles(); detail(id, typ);
  };
  if ($('weg')) $('weg').onclick = () => { delete S.preis[id + typ]; alles(); detail(id, typ) };
  belegung(s, typ);
}
$('dlg').addEventListener('close', () => { if (!$('dlg').open) offen = null }); // kommt verzögert, evtl. ist schon die nächste Säule offen
$('dlg').addEventListener('click', e => e.target === $('dlg') && $('dlg').close());

// Karte: Leaflet mit fest eingebauten Ausschnitten von TopPlusOpen
let M = null, haufen = null, blau = null, stand = '';
const ZIEL = { Amberg: [49.4454, 11.8583, 13], Hirschau: [49.5437, 11.9463, 13], Weiden: [49.672, 12.152, 13] };
let folgen = false;
function springe(r) { if (folgen) folge(false); r ? M.setView(ZIEL[r].slice(0, 2), ZIEL[r][2]) : M.fitBounds(D.stations.map(s => [s.lat, s.lon]), { paddingTopLeft: [16, 76], paddingBottomRight: [16, 60] }) }
const RAND = () => L.latLngBounds(L.CRS.EPSG3857.unproject(L.point(1280419, 6312674)), L.CRS.EPSG3857.unproject(L.point(1395075, 6428858)));
const rahmen = () => M.setMinZoom(M.getBoundsZoom(RAND(), true)); // Karte füllt immer das ganze Feld
function kartenbau() {
  const p = (x, y) => L.CRS.EPSG3857.unproject(L.point(x, y));
  M = L.map('map', { maxZoom: 15.5, zoomSnap: 0, zoomDelta: 1, zoomControl: false, maxBounds: RAND(), maxBoundsViscosity: 1 });
  L.control.zoom({ position: 'bottomright', zoomInTitle: 'Vergrößern', zoomOutTitle: 'Verkleinern' }).addTo(M);
  M.attributionControl.setPrefix('').addAttribution('© <a href="https://sgx.geodatenzentrum.de/web_public/gdz/datenquellen/Datenquellen_TopPlusOpen.pdf" target="_blank" rel="noopener">BKG 2026</a><br>dl-de/by-2-0');
  const stufen = {};
  for (const [n, z, x0, y0, x1, y1] of window.KACHELN) {
    M.getPane('z' + z) || (M.createPane('z' + z).style.zIndex = 200 + z);
    (stufen[z] ??= []).push(L.imageOverlay(`karte/${n}.jpg`, [p(x0, y0), p(x1, y1)], { pane: 'z' + z }));
  }
  // Jede Stufe liegt über der gröberen; geladen wird nur, was im Bild ist
  const nach = () => { const sicht = M.getBounds().pad(.2); for (const z in stufen) for (const o of stufen[z]) { const an = M.getZoom() >= z - .5 && sicht.intersects(o.getBounds()) || z === '11'; an !== M.hasLayer(o) && (an ? o.addTo(M) : o.remove()) } };
  M.on('moveend zoomend', nach);
  haufen = L.markerClusterGroup({ maxClusterRadius: 58, disableClusteringAtZoom: 15, showCoverageOnHover: false, spiderfyOnMaxZoom: false, iconCreateFunction: c => {
    const k = c.getAllChildMarkers().map(m => m.options), a = k.map(m => m.preis).filter(x => x != null), f = [...'gmrx'].find(x => k.some(m => m.ampel === x)), n = c.getChildCount(), g = n > 9 ? 68 : 62;
    return L.divIcon({ className: 'grp a ' + f, iconSize: [g, g], html: `${n}<small>${a.length ? 'ab ' + z(Math.min(...a)) : 'offen'}</small>` });
  } }).addTo(M);
  M.on('dragstart', () => folge(false)); haufen.on('clusterclick', () => folge(false));
  haufen.on('click', e => detail(e.layer.options.id));
  // Blaue Kärtchen für Aktionen von heute: immer sichtbar, auch wenn gerade die andere Ladeart gewählt ist
  M.createPane('blau').style.zIndex = 640; M.createPane('ich').style.zIndex = 630; // eigener Standort über den Säulen
  blau = L.featureGroup([]).addTo(M);
  blau.on('click', e => detail(e.layer.options.id, e.layer.options.typ));
  rahmen(); springe(''); nach();
}
function pins() {
  haufen.clearLayers();
  haufen.addLayers(D.stations.filter(zeigen).map(s => {
    const { b, L: l } = best(s, S.typ), p = b ? b.p[1] : null, a = ampel(b, l, S.typ), w = p == null ? 32 : 52, v = (b && veraltet(b) ? ' alt' : '');
    return L.marker([s.lat, s.lon], { id: s.id, preis: p, ampel: a, title: `${s.op}, ${s.street}, ${AMPEL[a]}`, alt: `${s.op}, ${s.street}, ${p == null ? 'Preis offen' : z(p) + ' Euro je Kilowattstunde'}`, icon: L.divIcon({ className: 'pin a ' + a + v, iconSize: [w, 32], html: p == null ? '?' : z(p) }) });
  }));
}
function kaertchen() {
  blau.clearLayers();
  D.stations.flatMap(s => { const x = jetztAkt(s)[0]; return x ? [L.marker([s.lat, s.lon], { pane: 'blau', id: s.id, typ: x.typ, preis: x.preis, title: `Aktion heute: ${s.op}, ${s.street}, ${aktText(x)}`, alt: `Aktion heute: ${s.op}, ${aktText(x)}`, icon: L.divIcon({ className: 'bk', iconSize: [84, 40], iconAnchor: [42, 68], html: `<small>${esc(s.op.split(' ')[0])}</small>${esc(aktText(x))}` }) })] : [] }).forEach(m => blau.addLayer(m));
}
// Vorschlag vom eigenen Standort aus, Fahrt eingerechnet
function tipp() {
  const o = orte[HIER], T = o && S.ort === HIER ? D.stations.filter(zeigen).map(s => blick(s, o)).filter(t => t.b).sort(reihe)[0] : null;
  $('tipp').hidden = !T || T.km > 60; if ($('tipp').hidden) return;
  $('tipp').dataset.s = T.s.id; $('tipp').innerHTML = `<b>Tipp: ${esc(T.s.op)}</b>, ${esc(T.s.street)}, ${esc(T.s.city)}<br><span class="n">${eur(T.b.summe)}${T.f ? ` + ${eur(T.f.eur)} Fahrt` : ''} · ${esc(T.b.name)} · ${z(T.km, 1)} km</span>`;
}
function karte() {
  const m = $('map'), h = innerHeight - m.getBoundingClientRect().top - document.querySelector('nav').offsetHeight;
  m.style.height = Math.max(260, h) + 'px';
  if (!M) kartenbau(); else { M.invalidateSize(); rahmen() }
  $('legA').innerHTML = [['g', 'bis ' + z(GRENZE[S.typ][0])], ['m', 'bis ' + z(GRENZE[S.typ][1])], ['r', 'teurer'], ['x', 'offen']].map(([k, t]) => `<i class="a ${k}"></i>${t}`).join('');
  $('legD').textContent = D.alterTage > 14 ? `Achtung: Preise sind ${D.alterTage} Tage alt` : ''; $('legD').hidden = D.alterTage <= 14; $('legD').className = 'n warn';
  tipp();
  $('typK').value = S.typ; $('nurMK').setAttribute('aria-pressed', S.nurM); ohnePreis('alleK');
  const neu = JSON.stringify([S.car, S.alle, S.favs, S.zeit, S.dauer, S.von, S.bis, S.typ, S.nurM, S.meine, S.preis, S.eig, S.vAC, S.vDC, S.kw, S.nM]);
  if (neu !== stand) { stand = neu; pins(); kaertchen() }
}
// Eigener Standort: nur auf der eigenen Website, Artefakte dürfen ihn nicht abfragen
let ich = null;
const kannOrt = window.EIGENE_SEITE && 'geolocation' in navigator;
let woT = 0;
function wo(t) { // Knopf bleibt ein Symbol, Meldungen erscheinen kurz darunter
  clearTimeout(woT); $('woI').hidden = t === HIER; $('woI').textContent = t;
  if (t !== HIER && t !== 'Suche …') woT = setTimeout(() => $('woI').hidden = true, t.length > 60 ? 15000 : 7000);
}
// Laufender Standort: solange die App offen ist, meldet das Handy jede Bewegung (etwa jede Sekunde).
// Nach einem Tipp auf den Knopf folgt die Karte, bis man sie selbst verschiebt oder woanders hinspringt.
let sucht = false, lauf = null, letzte = null, gerechnet = null;
function folge(an) { folgen = an; $('wo').classList.toggle('an', an); $('wo').setAttribute('aria-pressed', an) }
function punkt(c) { ich ? ich.setLatLng(c) : ich = L.circleMarker(c, { pane: 'ich', radius: 9, color: '#fff', weight: 3, fillColor: '#1f6feb', fillOpacity: 1 }).addTo(M).bindTooltip('Du bist hier') }
function bewegt(p) {
  const c = [p.coords.latitude, p.coords.longitude]; letzte = p; orte[HIER] = c;
  if (!M || !RAND().contains(c)) return;
  punkt(c);
  if (folgen && S.tab === 'karte' && !$('dlg').open && M.latLngToContainerPoint(c).distanceTo(M.getSize().divideBy(2)) > 4) M.panTo(c, { animate: true, duration: .4 });
  // Entfernungen und Tipp erst nach 150 m neu rechnen, sonst springt die Liste ständig
  if (S.ort === HIER && !$('dlg').open && (!gerechnet || Rechner.km(...gerechnet, ...c) > .15)) { gerechnet = c; if (S.tab === 'karte') tipp(); if (S.tab === 'laden') liste() }
}
function mitlaufen() {
  if (lauf != null || document.hidden) return;
  lauf = navigator.geolocation.watchPosition(bewegt, e => { if (e.code === 1) { anhalten(); mit = false; folge(false) } }, { enableHighAccuracy: true, maximumAge: 1000, timeout: 30000 });
}
function anhalten() { if (lauf != null) navigator.geolocation.clearWatch(lauf); lauf = null }
let mit = false; document.addEventListener('visibilitychange', () => { if (document.hidden) anhalten(); else if (mit) mitlaufen() }); // im Hintergrund aus, spart Akku
function orten(leise) {
  if (sucht) return; sucht = true; // läuft schon eine Messung, nicht doppelt starten
  if (!leise) wo('Suche …');
  const da = p => {
    sucht = false; const c = [p.coords.latitude, p.coords.longitude], m = p.coords.accuracy; letzte = p; gerechnet = c; orte[HIER] = c; S.ort = HIER; $('ort').value = HIER; wo(HIER); mit = true; mitlaufen();
    if (M && RAND().contains(c)) {
      punkt(c); alles();
      if (!leise && S.tab === 'karte') { folge(false); setTimeout(() => { M.setView(orte[HIER], Math.max(13, M.getZoom()), { animate: false }); folge(true) }, 350) } // erst laufende Bewegung enden lassen
      if (!leise) { wo(`Standort läuft mit, auf etwa ${m < 1000 ? Math.max(5, Math.round(m / 5) * 5) + ' m' : z(m / 1000, 1) + ' km'} genau`); clearTimeout(woT); woT = setTimeout(() => $('woI').hidden = true, 2500) }
    } else { if (!leise) wo('Dein Standort liegt außerhalb der Karte'); alles() }
  };
  const weg = e => {
    sucht = false;
    if (!leise) {
      wo(e.code === 1 ? 'Standort ist gesperrt. iPhone: Einstellungen → Datenschutz & Sicherheit → Ortungsdienste → Safari-Websites → „Beim Verwenden“. Dann App neu öffnen.' : (orte[HIER] ? 'Kein neuer Standort gefunden, der alte bleibt stehen. Bitte' : 'Handy findet gerade keinen Standort. Bitte') + ' gleich noch mal tippen, am besten draußen oder mit WLAN an.');
      if (S.ort === HIER && !orte[HIER]) { S.ort = 'Amberg'; alles() }
    }
    $('ort').value = S.ort;
  };
  // Auf Knopfdruck immer neu und genau messen (GPS), sonst ungefähr über WLAN und Funkzelle. Beim Start reicht der schnelle Standort.
  const geo = navigator.geolocation, genau = { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }, grob = { enableHighAccuracy: false, timeout: 10000, maximumAge: leise ? 300000 : 0 };
  const [a, b] = leise ? [grob, genau] : [genau, grob];
  if (!leise && lauf != null && letzte && Date.now() - letzte.timestamp < 5000) return da(letzte); // läuft schon mit: sofort hinspringen
  geo.getCurrentPosition(da, e => e.code === 1 ? weg(e) : geo.getCurrentPosition(da, weg, b), a);
}
if (kannOrt) { $('wo').hidden = false; $('wo').onclick = () => orten(false) }
$('tipp').onclick = () => detail($('tipp').dataset.s);
document.querySelectorAll('[data-z]').forEach(b => b.onclick = () => springe(b.dataset.z));
$('typK').onchange = e => { S.typ = $('typ').value = e.target.value; alles() };
$('filt').onclick = () => { const p = $('fp'); p.hidden = !p.hidden; $('filt').setAttribute('aria-expanded', !p.hidden) };
$('nurMK').onclick = () => { S.nurM = !S.nurM; alles() };
$('lade').onclick = () => { S.auf = !S.auf; alles() };
addEventListener('resize', () => S.tab === 'karte' && karte());

function alles() {
  document.querySelectorAll('nav button').forEach(b => b.dataset.t === S.tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  for (const t of ['laden', 'karte', 'karten', 'auto']) $('s-' + t).hidden = t !== S.tab;
  $('akt').textContent = $('aktK').textContent = aktZahl() ? `Aktionen ${aktZahl()}` : 'Aktionen'; document.body.dataset.tab = S.tab; kopf(); if (S.tab === 'laden') liste(); if (S.tab === 'karte') karte(); if (S.tab === 'karten') kartenliste(); if (S.tab === 'auto') auto(); save();
}
document.querySelector('nav').onclick = e => { const t = e.target.dataset.t; if (t) { S.tab = t; alles(); scrollTo(0, 0) } };
$('reg').onclick = e => { const r = e.target.dataset.r; if (r != null) { S.reg = r; if (r) S.ort = r === 'Weiden' ? 'Weiden i.d.OPf.' : r; $('ort').value = S.ort; limit = 30; alles() } };
$('list').onclick = e => { const b = e.target.closest('[data-s]'); if (b) detail(b.dataset.s) };
$('mehr').onclick = () => { limit += 40; liste() };
$('nurM').onclick = () => { S.nurM = !S.nurM; alles() }; $('fav').onclick = () => { S.fav = !S.fav; alles() };
$('von').oninput = e => { S.von = +e.target.value; if (S.bis < S.von + 5) S.bis = S.von + 5; alles() };
$('bis').oninput = e => { S.bis = +e.target.value; if (S.von > S.bis - 5) S.von = S.bis - 5; alles() };
$('q').oninput = e => { S.q = e.target.value; limit = 30; alles() };
for (const k of ['sort', 'ort', 'typ']) $(k).onchange = e => { if (k === 'ort' && e.target.value === HIER) { orten(false); return } S[k] = e.target.value; alles() };
$('alle').onclick = $('alleK').onclick = () => { S.alle = !S.alle; alles() };
$('umweg').onclick = () => { S.umweg = !S.umweg; alles() };
$('mAkku').onclick = () => { S.zeit = false; alles() }; $('mZeit').onclick = () => { S.zeit = true; alles() };
$('dauer').oninput = e => { S.dauer = +e.target.value; alles() };
$('kw').onclick = e => { const w = +e.target.dataset.kw; if (w) { S.kw = w; autoWahl(); alles() } };
for (const [k, a, b] of [['vAC', 0, 30], ['vDC', 0, 20], ['use', 8, 40], ['nM', 1, 40]]) { $(k).oninput = e => { const n = parseFloat(e.target.value); if (n >= a && n <= b) { S[k] = n; alles() } }; $(k).onblur = () => $(k).value = S[k] }
for (const [i, k] of [['eigN', 'n'], ['eigA', 'a'], ['eigD', 'd'], ['eigF', 'f']]) $(i).oninput = e => { S.eig[k] = e.target.value; save() };
$('cards').onchange = e => { const c = e.target.dataset.c; if (c) { S.meine = e.target.checked ? [...S.meine, c] : S.meine.filter(x => x !== c); save() } };
$('info').innerHTML = [...(D.temp != null ? ['Reichweite und Kosten je 100 km richten sich nach der vorhergesagten Tagestemperatur (7 bis 20 Uhr, Raum Hirschau). Die Kurve ist ein Durchschnitt aus Messungen, Kurzstrecken im Winter brauchen mehr. Trägst du einen eigenen Verbrauch ein, gilt der unverändert. Wetterdaten: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a>, <a href="https://creativecommons.org/licenses/by/4.0/deed.de" target="_blank" rel="noopener">CC BY 4.0</a>, daraus Tagesmittel berechnet.'] : []), ...(D.sprit ? ['Vergleich mit Benzin bei Hybriden: Verbrauch mit leerem Akku aus Tests, dazu der Durchschnittspreis für Super E10 in Amberg, einmal am Tag geholt von <a href="https://www.benzinpreis-aktuell.de/e10preise-amberg-heute" target="_blank" rel="noopener">benzinpreis-aktuell.de</a> (Daten der Markttransparenzstelle für Kraftstoffe).'] : []), `Standorte: Ladesäulenregister der Bundesnetzagentur, Stand ${D.register}, Lizenz CC BY 4.0, ergänzt um drei Säulen von LadeSofort. Umkreis je 15 km um Amberg, Hirschau, Weiden und Rothenstadt.`, `Preise ohne Karte: zuerst die Pflichtmeldungen der Betreiber, gebündelt von MobiData BW (NVBW, Datenlizenz Deutschland Namensnennung 2.0, darin EnBW AG und Eco-Movement, CC BY 4.0). Abgerufen wird täglich, zusammengefasst je Säule. Sonst LadeSofort, Ladechef und andere, mit Datum bei jeder Säule.${D.hinweis ? ' ' + D.hinweis : ''} Bei Preisspannen rechnet die App mit dem oberen Wert.`, 'Ladekarten: Tarifseiten und Vergleichsportale. Lidl, Kaufland, EWE Go, ADAC, LadeVerbundPlus und Stadtwerke München werden einmal in der Woche automatisch geprüft. Das Datum steht bei jeder Karte.', 'Aktionen: Das Programm prüft jede Aktion täglich auf der Seite des Anbieters. Steht sie dort nicht mehr oder ist sie abgelaufen, verschwindet sie. Sinkt ein gemeldeter Preis um mindestens 4 Cent, zeigt die App das 30 Tage lang. Schlagzeilen von GoingElectric, elektroauto-news und electrive erscheinen nur als Hinweis.', 'Preise, die älter als 45 Tage sind oder kein Datum haben, sind auf der Karte blasser und tragen ihren Stand.', 'Fahrt: Luftlinie zum eigenen Standort mal 1,3, hin und zurück, mit deinem Verbrauch und dem Preis der Säule. Dein Standort bleibt auf dem Gerät.', 'Säulen ohne belegten Preis sind ausgeblendet. Über „Auch ohne Preis“ erscheinen sie, und du kannst dort selbst einen Preis eintragen. Danach bleiben sie sichtbar.', 'Zahlungsarten bei Säulen ohne Preis: Angaben der Betreiber im Ladesäulenregister, nicht geprüft.', 'Frei oder belegt: Beim Öffnen einer Säule fragt die App live bei MobiData BW nach. Nicht alle Betreiber melden das.', 'Straßenkarte: TopPlusOpen, © Bundesamt für Kartographie und Geodäsie 2026, dl-de/by-2-0.', 'Rangfolge: Zuerst zählen das Laden ohne Karte, kostenlose Karten und Apps sowie Karten, die du angehakt hast. Karten mit Kaufpreis oder Grundgebühr folgen erst danach.', 'Ampel bei AC: grün bis 0,45 €, gelb bis 0,55 €, darüber rot. Bei DC: grün bis 0,50 €, gelb bis 0,65 €. Blockiergebühren sind eingerechnet. Die Grenzen hat die App festgelegt, sie sind kein offizieller Maßstab.', 'Ladeverlust: 10 % bei AC und 5 % bei DC sind übliche Annahmen. Bezahlt wird der Strom ab Säule, nicht der im Akku.', 'Blockiergebühren sind für die reine Ladezeit gerechnet. Wer länger stehen bleibt, zahlt mehr. Ausnahmen in der Nacht sind nicht eingerechnet.', 'Deine Karten, Favoriten und eigenen Preise bleiben nur auf diesem Gerät.'].map(t => `<li>${esc(t)}</li>`).join('');
$('ort').innerHTML = (kannOrt ? `<option>${HIER}</option>` : '') + Object.keys(orte).sort((a, b) => a.localeCompare(b, 'de')).map(o => `<option>${esc(o)}</option>`).join('');
const start = d => {
  let l = null; try { l = JSON.parse(localStorage.getItem(KEY)) } catch (e) {}
  S = { ...S0, ...l, tab: 'karte', ...d }; S.eig = { ...S0.eig, ...S.eig }; if (!orte[S.ort]) S.ort = 'Amberg'; if (!D.cars[S.car]) { S.car = Object.keys(D.cars)[0]; const c = D.cars[S.car]; Object.assign(S, { von: c.von, bis: c.bis, use: c.use, kw: c.kw[0][0] }) } D.car = D.cars[S.car]; if (S.car === 'grandland' && S.use === 22) S.use = 20; if (S.je.grandland?.use === 22) S.je.grandland.use = 20; /* alter Richtwert war zu hoch */ if (!D.car.dcKw) S.typ = 'ac'; if (!D.car.kw.some(k => k[0] === S.kw)) S.kw = D.car.kw[0][0]; autoWahl();
  for (const k of ['q', 'sort', 'ort', 'typ', 'vAC', 'vDC', 'use', 'nM']) $(k).value = S[k];
  $('eigN').value = S.eig.n; $('eigA').value = S.eig.a; $('eigD').value = S.eig.d; $('eigF').value = S.eig.f; alles();
  // Standort startet beim Öffnen von selbst; das Handy fragt dabei, falls er noch nicht dauerhaft erlaubt ist
  if (kannOrt) Promise.resolve(navigator.permissions?.query({ name: 'geolocation' })).then(p => p?.state === 'denied' || orten(true), () => orten(true));
};
// Vom Home-Bildschirm bleibt die App oft tagelang offen: am neuen Tag neu laden
const tag0 = new Date().toDateString(); if (window.EIGENE_SEITE) document.addEventListener('visibilitychange', () => !document.hidden && new Date().toDateString() !== tag0 && location.reload());
const hot = window.claude?.hot; hot?.snapshot?.(() => S);
hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
}
