{
const D = window.DATEN, $ = i => document.getElementById(i), KEY = 'stromspatz1';
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const z = (n, d = 2) => n.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const eur = n => z(n) + ' €', zeit = m => { const t = Math.round(m); return t < 60 ? t + ' Min.' : Math.floor(t / 60) + ' Std. ' + String(t % 60).padStart(2, '0') + ' Min.' };
const pr = p => p[0] === p[1] ? z(p[1]) + ' €/kWh' : z(p[0]) + ' bis ' + z(p[1]) + ' €/kWh';
const zahl = s => { const n = parseFloat(String(s).replace(',', '.')); return n > 0 ? n : 0 };
const S0 = { tab: 'karte', auf: true, von: 20, bis: 80, reg: '', q: '', sort: 'preis', ort: 'Amberg', typ: 'ac', nurM: false, fav: false, meine: [], favs: [], preis: {}, eig: { n: '', a: '', d: '', f: '' }, vAC: 10, vDC: 5, kw: 11, use: D.car.use, nM: 4 };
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
const lad = (s, typ) => Rechner.ladung(D.car, { von: S.von, bis: S.bis, verlust: typ === 'ac' ? S.vAC : S.vDC, saeule: s ? s[typ][1] : typ === 'ac' ? 11 : 100, auto: typ === 'ac' ? S.kw : D.car.dcKw });
// Kostenlose Tarife zuerst; eigene Karten zählen wie kostenlose, weil sie schon da sind
const rang = w => hat(w.id) ? 0 : w.stufe, vor = (a, b) => rang(a) - rang(b) || a.summe - b.summe;
// Ampel nach Preis je kWh einschließlich Blockier- und Grundgebühr
const GRENZE = { ac: [.45, .55], dc: [.50, .65] };
const ampel = (w, L, typ) => { if (!w) return 'x'; const p = w.summe / L.brutto; return p <= GRENZE[typ][0] + 1e-9 ? 'g' : p <= GRENZE[typ][1] + 1e-9 ? 'm' : 'r' };
const AMPEL = { g: 'günstig', m: 'mittel', r: 'teuer', x: 'offen' };
function best(s, typ) {
  const L = lad(s, typ), all = Rechner.wege(s, typ, L, karten(), { proMonat: S.nM, preis: S.preis });
  const ok = all.filter(w => !w.unsicher && (w.id === 'adhoc' || hat(w.id) || (!S.nurM && !w.bedingung)));
  ok.sort(vor);
  return { L, all, b: ok[0] || null };
}

function kopf() {
  const L = lad(null, 'ac');
  $('von').value = S.von; $('bis').value = S.bis; $('vonT').textContent = S.von + ' %'; $('bisT').textContent = S.bis + ' %';
  $('lade').firstElementChild.textContent = S.auf ? 'Einklappen' : `Akku ${S.von} → ${S.bis} %`; $('lade').setAttribute('aria-expanded', S.auf); $('lb').classList.toggle('auf', S.auf);
  $('old').style.width = `calc((100% - 10px) * ${S.von / 100})`;
  $('new').style.cssText = `left:calc(5px + (100% - 10px) * ${S.von / 100});width:calc((100% - 10px) * ${(S.bis - S.von) / 100})`;
  $('kwh').firstElementChild.textContent = '+ ' + z(L.netto, 1) + ' kWh';
  $('sum').innerHTML = `<div><b>${z(L.brutto, 1)} kWh</b>bezahlst du (AC)</div><div><b>${z(L.verlust, 1)} kWh</b>gehen verloren</div><div><b>${Math.round(L.netto / S.use * 100)} km</b>mehr Reichweite</div>`;
}
function treffer() {
  const q = S.q.trim().toLowerCase(), o = orte[S.ort] || orte.Amberg;
  return D.stations.filter(s => s[S.typ] && (!S.reg || s.reg.includes(S.reg)) && (!S.fav || S.favs.includes(s.id)) && (!q || (s.op + ' ' + s.spot + ' ' + s.street + ' ' + s.zip + ' ' + s.city).toLowerCase().includes(q)))
    .map(s => ({ s, km: Rechner.km(o[0], o[1], s.lat, s.lon), ...best(s, S.typ) }))
    .sort((a, b) => S.sort === 'weg' ? a.km - b.km : (a.b ? 0 : 1) - (b.b ? 0 : 1) || (a.b ? vor(a.b, b.b) : 0) || a.km - b.km);
}
function liste() {
  $('reg').innerHTML = [['', 'Alle'], ['Amberg', 'Amberg'], ['Hirschau', 'Hirschau'], ['Weiden', 'Weiden, Rothenstadt']].map(([k, t]) => `<button data-r="${k}" aria-pressed="${S.reg === k}">${t}</button>`).join('');
  $('nurM').setAttribute('aria-pressed', S.nurM); $('fav').setAttribute('aria-pressed', S.fav);
  const T = treffer(), P = T.filter(t => t.b).length;
  $('cnt').textContent = T.length ? `${T.length} Standorte, ${P} mit Preis. Kosten für ${S.von} auf ${S.bis} %.` : S.fav ? 'Noch keine Favoriten. Öffne eine Säule und merke sie dir.' : 'Nichts gefunden. Ändere Suche oder Filter.';
  $('list').innerHTML = T.slice(0, limit).map(({ s, km, b, L }) => `<li><button data-s="${esc(s.id)}"><span><strong>${esc(s.op)}</strong><br><span class="s">${esc(s.street)}, ${esc(s.city)}</span><br><span class="dim s n">${s[S.typ][0]} × ${z(s[S.typ][1], 0)} kW · ${z(km, 1)} km · ${zeit(L.min)}</span></span>
  <span class="pr n">${b ? `<b class="a ${ampel(b, L, S.typ)}">${b.p[0] !== b.p[1] ? 'bis ' : ''}${eur(b.summe)}</b><span class="s">${AMPEL[ampel(b, L, S.typ)]} · ${pr(b.p)}</span><br><span class="s tag">${esc(b.name)}</span>${b.sure ? '' : '<br><span class="s warn">Preis unsicher</span>'}` : '<span class="dim s">Preis nicht bekannt</span>'}</span></button></li>`).join('');
  $('mehr').hidden = T.length <= limit;
}
function kartenliste() {
  const L = lad(null, 'ac');
  const kopfz = ['Kostenlos', 'Karte kostet einmalig', 'Mit Grundgebühr']; let st = -1;
  $('cards').innerHTML = D.cards.map(c => {
    const t = c.fee ? 2 : c.once ? 1 : 0, h = t === st ? '' : `<h3 style="margin:${t ? 24 : 6}px 0 8px">${kopfz[st = t]}</h3>`;
    const e = Object.values(c.nets), a = e.map(x => x.ac).concat(c.roam ? [c.roam.ac] : []).filter(Boolean), lo = Math.min(...a.map(x => x[0])), hi = Math.max(...a.map(x => x[1]));
    return `${h}<div class="k"><input type="checkbox" id="c-${c.id}" data-c="${c.id}" ${S.meine.includes(c.id) ? 'checked' : ''}><div><label for="c-${c.id}"><strong>${esc(c.name)}</strong></label><div class="n">${a.length ? 'AC ' + pr([lo, hi]) : 'AC-Preis nur in der App'} · ${c.fee ? eur(c.fee) + ' im Monat' : 'keine Grundgebühr'}</div>${c.need ? `<div class="s">Voraussetzung: ${esc(c.need)}</div>` : ''}<div class="dim s">${esc(c.note)}${c.block ? ` Blockiergebühr ab ${c.block.ac[0]} Min. AC: ${z(c.block.ac[1])} €/Min.${c.block.ac[2] ? ', höchstens ' + z(c.block.ac[2], 0) + ' €' : ''}.` : ''}${c.url ? ` <a href="${esc(c.url)}" target="_blank" rel="noopener">Tarifseite</a>` : ''}</div></div></div>`;
  }).join('');
}
function auto() {
  const a = lad(null, 'ac'), v = Rechner.ladung(D.car, { von: 0, bis: 100, verlust: S.vAC, saeule: 11, auto: S.kw });
  const r = (t, w) => `<div class="row n"><span>${t}</span><b>${w}</b></div>`;
  $('akku').innerHTML = r('Akku brutto (eingebaut)', z(D.car.gross, 1) + ' kWh') + r('Akku netto (nutzbar, Schätzung)', z(D.car.net, 1) + ' kWh') + r('Strom ab Säule für 0 auf 100 %', z(v.brutto, 1) + ' kWh') + r(`Strom ab Säule für ${S.von} auf ${S.bis} %`, z(a.brutto, 1) + ' kWh') + r(`Davon im Akku`, z(a.netto, 1) + ' kWh') + r('Dauer an 11 kW', zeit(a.min));
}
function detail(id) {
  const s = D.stations.find(x => x.id === id); if (!s) return; offen = id;
  const typ = s[S.typ] ? S.typ : s.ac ? 'ac' : 'dc', { L, all, b } = best(s, typ), g = S.nurM ? all.filter(w => w.id === 'adhoc' || hat(w.id)) : all;
  const mein = g.filter(w => w.id === 'adhoc' || hat(w.id)), rest = g.filter(w => w.id !== 'adhoc' && !hat(w.id)), gratis = rest.filter(w => !w.stufe), kostet = rest.filter(w => w.stufe), f = S.favs.includes(id);
  const zeile = w => `<div class="op ${w === b ? 'b' : ''} n"><span>${esc(w.name)}${w === b ? ' <span class="tag">Empfehlung</span>' : ''}</span><b class="a ${ampel(w, L, typ)}">${w.p[0] !== w.p[1] ? 'bis ' : ''}${eur(w.summe)}</b><span class="dim s">${pr(w.p)}${w.block ? ` · ${eur(w.block)} Blockiergebühr` : ''}${w.grund ? ` · ${eur(w.grund)} Grundgebühr-Anteil` : ''}${w.card?.once && !hat(w.id) ? ` · Karte einmalig ${eur(w.card.once)}` : ''}${w.id === 'adhoc' && !w.sure ? ' · <span class="warn">unsicher</span>' : ''}${w.bedingung && !hat(w.id) ? ` · nur mit: ${esc(w.card.need)}` : ''}</span><span class="dim s" style="text-align:right">${z(w.summe / L.netto * S.use)} €/100 km</span></div>`;
  $('dlg').innerHTML = `<div class="dh"><div><h2 id="dt">${esc(s.op)}</h2><div>${esc(s.street)}, ${esc(s.zip)} ${esc(s.city)}</div>${s.spot ? `<div class="s">${esc(s.spot)}</div>` : ''}</div><button id="zu">Schließen</button></div><div class="db">
  <p class="n">${s.ac ? `${s.ac[0]} × AC bis ${z(s.ac[1], 0)} kW` : ''}${s.ac && s.dc ? ' · ' : ''}${s.dc ? `${s.dc[0]} × DC bis ${z(s.dc[1], 0)} kW` : ''}${s.open ? ' · ' + (s.open === '24/7' ? 'rund um die Uhr' : esc(s.open)) : ''}</p>
  <div class="go"><a href="https://maps.apple.com/?daddr=${s.lat},${s.lon}&amp;dirflg=d" target="_blank" rel="noopener">Route starten</a><button class="btn" id="fv" aria-pressed="${f}">${f ? 'Aus Favoriten entfernen' : 'Merken'}</button>${S.tab === 'karte' ? '' : '<button class="btn" id="zk">Auf der Karte zeigen</button>'}</div>
  <h3>${S.von} auf ${S.bis} % mit ${typ.toUpperCase()}</h3><p class="n s" style="margin:4px 0 12px">${z(L.brutto, 1)} kWh ab Säule, ${z(L.netto, 1)} kWh im Akku, ${zeit(L.min)} mit ${z(L.kw, 0)} kW</p>
  ${mein.map(zeile).join('') || '<p class="dim">Kein Preis ohne Karte bekannt.</p>'}${rest.length ? `<h3 style="margin:20px 0 2px">Mit kostenlosen Karten und Apps</h3><p class="dim s" style="margin-bottom:8px">Preise laut Tarif. Ob die Karte an dieser Säule geht, zeigt die App des Anbieters.</p>${s.net === 'small' ? '<p class="warn s" style="margin-bottom:8px">Bei kleinen Betreibern ist nicht bestätigt, dass diese Karten funktionieren.</p>' : ''}${gratis.map(zeile).join('') || '<p class="dim">Keine passende bekannt.</p>'}${kostet.length ? `<h3 style="margin:22px 0 6px">Mit kostenpflichtigen Karten</h3>${kostet.map(zeile).join('')}` : ''}` : ''}${s.net === 'tesla' ? '<p class="s" style="margin-top:10px">Hier zahlst du über die Tesla-App. Fremde Karten gehen nicht.</p>' : ''}
  <div class="f" style="margin-top:20px"><label>Eigener Preis ohne Karte, ${typ.toUpperCase()} in €/kWh<input class="in" id="ep" inputmode="decimal" placeholder="z. B. 0,49" value="${S.preis[id + typ] ? z(S.preis[id + typ]) : ''}"></label></div><button class="btn" id="eps">Preis übernehmen</button>
  <p class="dim s" style="margin-top:14px">${s.src ? `Preis ohne Karte: ${esc(s.src)}${/\d{4}|Datum/.test(s.src) ? '' : ', Dezember 2026'}. ` : ''}Entscheidend ist der Preis, den Säule oder App vor dem Start anzeigen.</p></div>`;
  if (!$('dlg').open) $('dlg').showModal();
  $('zu').onclick = () => $('dlg').close();
  if ($('zk')) $('zk').onclick = () => { $('dlg').close(); if (s[typ]) S.typ = $('typ').value = typ; S.tab = 'karte'; alles(); M.setView([s.lat, s.lon], 14.5) };
  $('fv').onclick = () => { S.favs = f ? S.favs.filter(x => x !== id) : [...S.favs, id]; alles(); detail(id) };
  $('eps').onclick = () => { const v = zahl($('ep').value); if (v > 0 && v < 3) S.preis[id + typ] = v; else delete S.preis[id + typ]; alles(); detail(id) };
}
$('dlg').addEventListener('close', () => offen = null);
$('dlg').addEventListener('click', e => e.target === $('dlg') && $('dlg').close());

// Karte: Leaflet mit fest eingebauten Ausschnitten von TopPlusOpen
let M = null, haufen = null, stand = '';
const ZIEL = { Amberg: [49.4454, 11.8583, 13], Hirschau: [49.5437, 11.9463, 13], Weiden: [49.672, 12.152, 13] };
function springe(r) { r ? M.setView(ZIEL[r].slice(0, 2), ZIEL[r][2]) : M.fitBounds(D.stations.map(s => [s.lat, s.lon]), { paddingTopLeft: [16, 64], paddingBottomRight: [16, 60] }) }
const RAND = () => L.latLngBounds(L.CRS.EPSG3857.unproject(L.point(1280419, 6312674)), L.CRS.EPSG3857.unproject(L.point(1395075, 6428858)));
const rahmen = () => M.setMinZoom(M.getBoundsZoom(RAND(), true)); // Karte füllt immer das ganze Feld
function kartenbau() {
  const p = (x, y) => L.CRS.EPSG3857.unproject(L.point(x, y));
  M = L.map('map', { maxZoom: 15.5, zoomSnap: 0, zoomDelta: 1, zoomControl: false, maxBounds: RAND(), maxBoundsViscosity: 1 });
  L.control.zoom({ position: 'bottomright', zoomInTitle: 'Vergrößern', zoomOutTitle: 'Verkleinern' }).addTo(M);
  M.attributionControl.setPrefix('').addAttribution('© <a href="https://sgx.geodatenzentrum.de/web_public/gdz/datenquellen/Datenquellen_TopPlusOpen.pdf" target="_blank" rel="noopener">BKG 2026</a>, dl-de/by-2-0');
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
  haufen.on('click', e => detail(e.layer.options.id));
  rahmen(); springe(''); nach();
}
function pins() {
  haufen.clearLayers();
  haufen.addLayers(D.stations.filter(s => s[S.typ]).map(s => {
    const { b, L: l } = best(s, S.typ), p = b ? b.p[1] : null, a = ampel(b, l, S.typ), w = p == null ? 32 : 52;
    return L.marker([s.lat, s.lon], { id: s.id, preis: p, ampel: a, title: `${s.op}, ${s.street}, ${AMPEL[a]}`, alt: `${s.op}, ${s.street}, ${p == null ? 'Preis offen' : z(p) + ' Euro je Kilowattstunde'}`, icon: L.divIcon({ className: 'pin a ' + a, iconSize: [w, 32], html: p == null ? '?' : z(p) }) });
  }));
}
function karte() {
  const m = $('map'), h = innerHeight - m.getBoundingClientRect().top - document.querySelector('nav').offsetHeight;
  m.style.height = Math.max(260, h) + 'px';
  if (!M) kartenbau(); else { M.invalidateSize(); rahmen() }
  $('legT').textContent = S.nurM ? 'Ohne Karte oder mit deinen Karten' : 'Bester Preis ohne Abo';
  $('legA').innerHTML = [['g', 'bis ' + z(GRENZE[S.typ][0])], ['m', 'bis ' + z(GRENZE[S.typ][1])], ['r', 'teurer'], ['x', 'offen']].map(([k, t]) => `<i class="a ${k}"></i>${t}`).join('');
  $('legD').textContent = D.alterTage > 14 ? `Achtung: Preise sind ${D.alterTage} Tage alt` : `Preise geprüft am ${D.stand}`; $('legD').className = 'n ' + (D.alterTage > 14 ? 'warn' : 'dim');
  $('typK').value = S.typ; $('nurMK').setAttribute('aria-pressed', S.nurM);
  const neu = JSON.stringify([S.von, S.bis, S.typ, S.nurM, S.meine, S.preis, S.eig, S.vAC, S.vDC, S.kw, S.nM]);
  if (neu !== stand) { stand = neu; pins() }
}
// Eigener Standort: nur auf der eigenen Website, Artefakte dürfen ihn nicht abfragen
let ich = null;
if (window.EIGENE_SEITE && navigator.geolocation) {
  $('wo').hidden = false;
  $('wo').onclick = () => {
    $('wo').textContent = 'Suche …';
    navigator.geolocation.getCurrentPosition(p => {
      const c = [p.coords.latitude, p.coords.longitude]; $('wo').textContent = 'Mein Standort';
      if (!orte['Mein Standort']) $('ort').insertAdjacentHTML('afterbegin', '<option>Mein Standort</option>');
      orte['Mein Standort'] = c; S.ort = $('ort').value = 'Mein Standort'; save();
      if (!RAND().contains(c)) { $('wo').textContent = 'Außerhalb der Karte'; return }
      ich ? ich.setLatLng(c) : ich = L.circleMarker(c, { radius: 9, color: '#fff', weight: 3, fillColor: '#1f6feb', fillOpacity: 1 }).addTo(M).bindTooltip('Du bist hier');
      M.setView(c, 13);
    }, () => $('wo').textContent = 'Standort nicht erlaubt', { enableHighAccuracy: true, timeout: 12000 });
  };
}
document.querySelectorAll('[data-z]').forEach(b => b.onclick = () => springe(b.dataset.z));
$('typK').onchange = e => { S.typ = $('typ').value = e.target.value; alles() };
$('nurMK').onclick = () => { S.nurM = !S.nurM; alles() };
$('lade').onclick = () => { S.auf = !S.auf; alles() };
addEventListener('resize', () => S.tab === 'karte' && karte());

function alles() {
  document.querySelectorAll('nav button').forEach(b => b.dataset.t === S.tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  for (const t of ['laden', 'karte', 'karten', 'auto']) $('s-' + t).hidden = t !== S.tab;
  document.body.dataset.tab = S.tab; kopf(); if (S.tab === 'laden') liste(); if (S.tab === 'karte') karte(); if (S.tab === 'karten') kartenliste(); if (S.tab === 'auto') auto(); save();
}
document.querySelector('nav').onclick = e => { const t = e.target.dataset.t; if (t) { S.tab = t; alles(); scrollTo(0, 0) } };
$('reg').onclick = e => { const r = e.target.dataset.r; if (r != null) { S.reg = r; if (r) S.ort = r === 'Weiden' ? 'Weiden i.d.OPf.' : r; $('ort').value = S.ort; limit = 30; alles() } };
$('list').onclick = e => { const b = e.target.closest('[data-s]'); if (b) detail(b.dataset.s) };
$('mehr').onclick = () => { limit += 40; liste() };
$('nurM').onclick = () => { S.nurM = !S.nurM; alles() }; $('fav').onclick = () => { S.fav = !S.fav; alles() };
$('von').oninput = e => { S.von = +e.target.value; if (S.bis < S.von + 5) S.bis = S.von + 5; alles() };
$('bis').oninput = e => { S.bis = +e.target.value; if (S.von > S.bis - 5) S.von = S.bis - 5; alles() };
$('q').oninput = e => { S.q = e.target.value; limit = 30; alles() };
for (const k of ['sort', 'ort', 'typ']) $(k).onchange = e => { S[k] = e.target.value; alles() };
$('kw').onchange = e => { S.kw = +e.target.value; alles() };
for (const [k, a, b] of [['vAC', 0, 30], ['vDC', 0, 20], ['use', 8, 40], ['nM', 1, 40]]) { $(k).oninput = e => { const n = parseFloat(e.target.value); if (n >= a && n <= b) { S[k] = n; alles() } }; $(k).onblur = () => $(k).value = S[k] }
for (const [i, k] of [['eigN', 'n'], ['eigA', 'a'], ['eigD', 'd'], ['eigF', 'f']]) $(i).oninput = e => { S.eig[k] = e.target.value; save() };
$('cards').onchange = e => { const c = e.target.dataset.c; if (c) { S.meine = e.target.checked ? [...S.meine, c] : S.meine.filter(x => x !== c); save() } };
$('info').innerHTML = [`Standorte: Ladesäulenregister der Bundesnetzagentur, Stand ${D.register}, Lizenz CC BY 4.0, ergänzt um drei Säulen von LadeSofort. Umkreis je 15 km um Amberg, Hirschau, Weiden und Rothenstadt.`, `Preise ohne Karte: LadeSofort und Ladechef, abgerufen am ${D.stand}.${D.hinweis ? ' ' + D.hinweis : ''} Bei Preisspannen rechnet die App mit dem oberen Wert.`, `Ladekarten: Tarifseiten und Vergleichsportale, Stand ${D.stand}. Geprüft wird einmal in der Woche.`, 'Straßenkarte: TopPlusOpen, © Bundesamt für Kartographie und Geodäsie 2026, dl-de/by-2-0.', 'Akku: 61 kWh brutto laut ADAC, 58 kWh nutzbar laut EV Database (dort geschätzt). Kia nennt den nutzbaren Wert nicht.', 'Rangfolge: Zuerst zählen das Laden ohne Karte, kostenlose Karten und Apps sowie Karten, die du angehakt hast. Karten mit Kaufpreis oder Grundgebühr folgen erst danach.', 'Ampel bei AC: grün bis 0,45 €, gelb bis 0,55 €, darüber rot. Bei DC: grün bis 0,50 €, gelb bis 0,65 €. Blockiergebühren sind eingerechnet. Die Grenzen hat die App festgelegt, sie sind kein offizieller Maßstab.', 'Ladeverlust: 10 % bei AC und 5 % bei DC sind übliche Annahmen. Bezahlt wird der Strom ab Säule, nicht der im Akku.', 'Blockiergebühren sind für die reine Ladezeit gerechnet. Wer länger stehen bleibt, zahlt mehr. Ausnahmen in der Nacht sind nicht eingerechnet.', 'Deine Karten, Favoriten und eigenen Preise bleiben nur auf diesem Gerät.'].map(t => `<li>${esc(t)}</li>`).join('');
$('ort').innerHTML = Object.keys(orte).sort((a, b) => a.localeCompare(b, 'de')).map(o => `<option>${esc(o)}</option>`).join('');
const start = d => {
  let l = null; try { l = JSON.parse(localStorage.getItem(KEY)) } catch (e) {}
  S = { ...S0, ...l, tab: 'karte', ...d }; S.eig = { ...S0.eig, ...S.eig }; if (!orte[S.ort]) S.ort = 'Amberg';
  for (const k of ['q', 'sort', 'ort', 'typ', 'vAC', 'vDC', 'use', 'nM']) $(k).value = S[k]; $('kw').value = S.kw;
  $('eigN').value = S.eig.n; $('eigA').value = S.eig.a; $('eigD').value = S.eig.d; $('eigF').value = S.eig.f; alles();
};
const hot = window.claude?.hot; hot?.snapshot?.(() => S);
hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
}
