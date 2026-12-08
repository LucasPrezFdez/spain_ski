{
'use strict';

/* ================= Utilidades ================= */
const EST = (window.ESTACIONES || []).slice();
const IDX = window.PISTAS_INDICE || {};
const porId = Object.fromEntries(EST.map(e => [e.id, e]));
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const url = u => (typeof u === 'string' && /^https?:\/\//i.test(u.trim()) ? u.trim() : null);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const nf = new Intl.NumberFormat('es-ES');
const fmtN = n => (n == null || Number.isNaN(n) ? '–' : nf.format(n));
const fmtE = n => {
  if (n == null || Number.isNaN(+n)) return 'Consultar';
  const dec = Math.round(n * 100) % 100 !== 0;
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: dec ? 2 : 0, maximumFractionDigits: dec ? 2 : 0 }).format(n);
};
const parseD = s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
const fmtD = (d, conAno = true) => d ? d.toLocaleDateString('es-ES', conAno ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' }) : 'Sin fecha';
const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
const guarda = (k, v) => { try { localStorage.setItem('esqui-es:' + k, JSON.stringify(v)); } catch {} };
const lee = (k, def) => { try { const v = localStorage.getItem('esqui-es:' + k); return v ? JSON.parse(v) : def; } catch { return def; } };
const oscuro = () => {
  const t = document.documentElement.dataset.theme;
  return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
};

const COLOR = { verde: '#1f9d55', azul: '#1f6fe0', roja: '#e0322b', negra: '#111111', itinerario: '#f39200', nordica: '#0aa5a5', snowpark: '#c2410c', trineo: '#8b5a2b', 'sin-dato': '#7b8794' };
const NOMBRE_DIF = { verde: 'Pista verde', azul: 'Pista azul', roja: 'Pista roja', negra: 'Pista negra', itinerario: 'Itinerario / freeride', nordica: 'Circuito nórdico', snowpark: 'Snowpark', trineo: 'Zona de trineo', 'sin-dato': 'Pista' };
const NOMBRE_REMONTE = { chair_lift: 'Telesilla', gondola: 'Telecabina', cable_car: 'Teleférico', drag_lift: 'Telesquí', 't-bar': 'Telesquí de ancla', 'j-bar': 'Telesquí', platter: 'Telesquí de plato', rope_tow: 'Telecuerda', magic_carpet: 'Cinta transportadora', mixed_lift: 'Telemix' };

const cotaMax = e => e.altitud?.max ?? null;
const precioRef = e => e.forfait_ref?.precio ?? null;

// Estado según el último parte recopilado (estado_hoy, fechado) y las fechas previstas de temporada
function temporadaDe(e) {
  const ini = parseD(e.temporada?.inicio_previsto), fin = parseD(e.temporada?.fin_previsto);
  const f = parseD(e.estado_fecha);
  const cuando = f ? ' (' + fmtD(f, false) + ')' : '';
  if (e.estado === 'cerrada') return { txt: 'Cerrada esta temporada', cls: 'cerrada', ini, fin };
  if (e.estado === 'incierta') return { txt: 'Temporada sin confirmar', cls: 'cerrada', ini, fin };
  if (fin && hoy > fin) return { txt: 'Temporada terminada', cls: 'cerrada', ini, fin };
  if (e.estado_hoy === 'abierta') return { txt: 'Abierta' + cuando, cls: 'abierta', ini, fin };
  if (e.estado_hoy === 'pendiente') return { txt: 'Sin abrir aún' + cuando, cls: 'pronto', ini, fin };
  if (ini && hoy < ini) return { txt: 'Abre el ' + fmtD(ini, false), cls: 'pronto', ini, fin };
  if (ini) return { txt: 'Temporada desde el ' + fmtD(ini, false), cls: '', ini, fin };
  return { txt: 'Temporada 2026-27', cls: '', ini, fin };
}
// Solo entran en comparativas los precios oficiales de esta temporada de estaciones en funcionamiento
const comparable = e => e.estado === 'operativa' && e.precios?.temporada === '2026-27' && precioRef(e) != null;
const TIPO = { alpina: 'Esquí alpino', nordica: 'Esquí nórdico', indoor: 'Pista cubierta' };

function cuenta(el, valor, fmt = fmtN) {
  if (valor == null || reduce) { el.textContent = fmt(valor); return; }
  const t0 = performance.now(), dur = 1000;
  const paso = t => {
    const k = Math.min(1, (t - t0) / dur);
    const v = valor * (1 - (1 - k) ** 3);
    el.textContent = fmt(k < 1 ? Math.round(v) : valor);
    if (k < 1) requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
}

/* ================= Cabecera ================= */
const top = $('.top');
const app = $('#app');

const h1 = $('h1');
h1.setAttribute('aria-label', h1.textContent);
h1.innerHTML = h1.textContent.split(' ').map((w, i) => `<span class="l" aria-hidden="true" style="animation-delay:${i * 70}ms">${esc(w)}</span>`).join(' ');

function cifras() {
  const ops = EST.filter(e => e.estado !== 'cerrada');
  const km = ops.reduce((s, e) => s + (e.tipo === 'alpina' ? (e.km_esquiables || 0) : 0), 0);
  const alta = ops.filter(cotaMax).sort((a, b) => cotaMax(b) - cotaMax(a))[0];
  const barata = ops.filter(e => e.tipo === 'alpina' && comparable(e)).sort((a, b) => precioRef(a) - precioRef(b))[0];
  const dd = $$('#cifras dd');
  cuenta(dd[0], ops.length);
  cuenta(dd[1], Math.round(km));
  cuenta(dd[2], alta ? cotaMax(alta) : null, v => fmtN(v) + ' m');
  cuenta(dd[3], barata ? precioRef(barata) : null, v => fmtE(v));
  if (alta) dd[2].parentElement.title = alta.nombre;
  if (barata) dd[3].parentElement.title = barata.nombre + ': ' + (barata.forfait_ref.concepto || '');
}

/* Nieve en la cabecera */
(function nieve() {
  const cv = $('#nieve'), ctx = cv.getContext('2d');
  let W = 0, H = 0, copos = [], vivo = true, raf = 0;
  let s = 7;
  const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  const tam = () => {
    const dpr = Math.min(2, devicePixelRatio || 1);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(140, W / 12));
    copos = Array.from({ length: n }, () => ({ x: rnd() * W, y: rnd() * H, r: 0.8 + rnd() * 2.4, v: 0.25 + rnd() * 0.8, f: rnd() * 6.28 }));
  };
  const pinta = () => {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    for (const c of copos) { ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, 6.283); ctx.fill(); }
  };
  const mueve = () => {
    for (const c of copos) {
      c.y += c.v; c.f += 0.012; c.x += Math.sin(c.f) * 0.35;
      if (c.y > H + 4) { c.y = -4; c.x = rnd() * W; }
    }
    pinta();
    if (vivo) raf = requestAnimationFrame(mueve);
  };
  const ro = new ResizeObserver(() => { tam(); pinta(); });
  ro.observe(cv);
  if (reduce) return;
  const io = new IntersectionObserver(([en]) => {
    vivo = en.isIntersecting;
    cancelAnimationFrame(raf);
    if (vivo) raf = requestAnimationFrame(mueve);
  });
  io.observe(top);
})();

/* ================= Mapa ================= */
const map = L.map('mapa', { zoomSnap: 0.25, minZoom: 5, maxZoom: 18, worldCopyJump: false, zoomControl: true }).setView([40.4, -3.7], 6);
const attrOSM = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const paneEt = map.createPane('etiquetas'); paneEt.style.zIndex = 350; paneEt.style.pointerEvents = 'none';
const esri = (svc, extra = {}) => L.tileLayer(`https://server.arcgisonline.com/ArcGIS/rest/services/${svc}/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 18, ...extra });
const attrEsri = 'Mapa base © <a href="https://www.esri.com">Esri</a>';
const base = {
  Mapa: L.layerGroup([
    esri(oscuro() ? 'Canvas/World_Dark_Gray_Base' : 'Canvas/World_Light_Gray_Base', { maxNativeZoom: 16, attribution: attrEsri + ', HERE, Garmin, ' + attrOSM }),
    esri(oscuro() ? 'Canvas/World_Dark_Gray_Reference' : 'Canvas/World_Light_Gray_Reference', { maxNativeZoom: 16, pane: 'etiquetas' }),
  ]),
  'Topográfico': esri('World_Topo_Map', { attribution: attrEsri + ', HERE, Garmin, USGS, ' + attrOSM }),
  Relieve: L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', { subdomains: 'abc', maxZoom: 17, attribution: attrOSM + ', SRTM | © <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)' }),
  'Satélite': esri('World_Imagery', { attribution: 'Imágenes © Esri, Maxar, Earthstar Geographics' }),
};
const opensnow = L.tileLayer('https://tiles.opensnowmap.org/pistes/{z}/{x}/{y}.png', { maxZoom: 18, attribution: 'Pistas © <a href="https://www.opensnowmap.org">OpenSnowMap</a>' });
let baseActual = 'Mapa', baseElegida = false, cambioAuto = false;
base.Mapa.addTo(map);
function ponBase(nombre) {
  if (baseElegida || baseActual === nombre) return;
  cambioAuto = true;
  map.removeLayer(base[baseActual]); base[nombre].addTo(map); baseActual = nombre;
  cambioAuto = false;
}
L.control.layers(base, { 'Pistas (OpenSnowMap)': opensnow }, { position: 'topright' }).addTo(map);
map.on('baselayerchange', ev => { baseActual = ev.name; if (!cambioAuto) baseElegida = true; });
L.control.scale({ imperial: false, position: 'bottomright' }).addTo(map);
const roMapa = new ResizeObserver(() => map.invalidateSize());
roMapa.observe($('#mapa'));

const glifo = '<svg viewBox="0 0 24 16" aria-hidden="true"><path d="M1 15 8.5 3l4 6 3-4.5L23 15z" fill="#fff"/></svg>';
const marcadores = {};
function colorMarca(e) { return e.estado === 'cerrada' ? 'var(--cerrada)' : e.tipo === 'nordica' ? 'var(--nordica)' : e.tipo === 'indoor' ? 'var(--snowpark)' : 'var(--azul)'; }
function creaMarcadores() {
  const orden = EST.filter(e => e.coordenadas).sort((a, b) => b.coordenadas.lat - a.coordenadas.lat);
  orden.forEach((e, i) => {
    const km = e.km_esquiables || 5;
    const t = Math.round(Math.max(26, Math.min(44, 22 + Math.sqrt(km) * 1.7)));
    const icon = L.divIcon({
      className: '',
      iconSize: [t, t], iconAnchor: [t / 2, t * 1.25],
      html: `<div class="mk mk-entra" style="--c:${colorMarca(e)};--d:${reduce ? 0 : (300 + i * 35)}ms"><span class="mk-pin"></span>${glifo}<span class="mk-onda"></span></div>`,
    });
    const m = L.marker([e.coordenadas.lat, e.coordenadas.lng], { icon, title: e.nombre, riseOnHover: true, keyboard: true });
    const sub = [e.km_esquiables ? fmtN(e.km_esquiables) + ' km' : null, cotaMax(e) ? fmtN(cotaMax(e)) + ' m' : null, precioRef(e) ? fmtE(precioRef(e)) + ' forfait' : null].filter(Boolean).join(', ');
    m.bindTooltip(`${esc(e.nombre)}<small>${esc(sub || temporadaDe(e).txt)}</small>`, { className: 'et', direction: 'top', offset: [0, -t * 1.05] });
    m.on('click', () => abrir(e.id));
    m.addTo(map);
    marcadores[e.id] = m;
  });
}
function encuadraEspana(animado = true) {
  const pts = EST.filter(e => e.coordenadas).map(e => [e.coordenadas.lat, e.coordenadas.lng]);
  if (!pts.length) return;
  const b = L.latLngBounds(pts).pad(0.08);
  if (animado && !reduce) map.flyToBounds(b, { duration: 1.2 }); else map.fitBounds(b, { animate: false });
}

/* ---- Trazado de pistas (OpenStreetMap) ---- */
const cargadas = {};
function cargaPistas(id) {
  if (window.PISTAS?.[id]) return Promise.resolve(window.PISTAS[id]);
  if (!IDX[id]) return Promise.resolve(null);
  if (cargadas[id]) return cargadas[id];
  cargadas[id] = new Promise(res => {
    const s = document.createElement('script');
    s.src = `data/pistas/${encodeURIComponent(id)}.js`;
    s.onload = () => res(window.PISTAS?.[id] || null);
    s.onerror = () => res(null);
    document.head.appendChild(s);
  });
  return cargadas[id];
}
let capaPistas = null, boundsPistas = null;
function quitaPistas() {
  if (capaPistas) { map.removeLayer(capaPistas); capaPistas = null; }
  boundsPistas = null;
  $('#leyenda').hidden = true;
}
// Dibujo animado: cada tramo se traza con stroke-dashoffset; al terminar (o si el usuario hace zoom) se limpia.
let animados = new Set();
const fijaTrazo = p => { p.classList.remove('pista-anim'); p.style.strokeDasharray = ''; animados.delete(p); };
function anima(layer, delay) {
  const p = layer._path; if (!p || reduce) return;
  const len = p.getTotalLength();
  if (!len) return;
  p.style.strokeDasharray = `${len + 2}px ${len + 2}px`;
  p.style.setProperty('--len', len + 2 + 'px');
  p.style.setProperty('--d', delay + 'ms');
  p.classList.add('pista-anim');
  animados.add(p);
  p.addEventListener('animationend', () => fijaTrazo(p), { once: true });
  setTimeout(() => animados.has(p) && fijaTrazo(p), delay + 2000);
}
map.on('zoomstart', () => animados.forEach(fijaTrazo));
function dibujaPistas(d) {
  quitaPistas();
  capaPistas = L.featureGroup().addTo(map);
  const lineas = d.pistas.filter(p => !p.a).sort((a, b) => (b.c[0][0] - a.c[0][0]));
  const areas = d.pistas.filter(p => p.a);
  for (const p of areas) {
    L.polygon(p.c, { color: COLOR[p.d] || COLOR['sin-dato'], weight: 1, opacity: 0.5, fillOpacity: 0.16, interactive: false }).addTo(capaPistas);
  }
  const total = lineas.length + d.remontes.length;
  const paso = Math.min(28, 1600 / Math.max(1, total));
  lineas.forEach((p, i) => {
    const c = COLOR[p.d] || COLOR['sin-dato'];
    const casing = L.polyline(p.c, { color: '#ffffff', weight: 7, opacity: 0.85, lineCap: 'round', lineJoin: 'round', interactive: false }).addTo(capaPistas);
    const l = L.polyline(p.c, { color: c, weight: 4, opacity: 1, lineCap: 'round', lineJoin: 'round', className: 'pista' }).addTo(capaPistas);
    const txt = `${esc(p.n || NOMBRE_DIF[p.d] || 'Pista')}<small>${esc(NOMBRE_DIF[p.d] || 'Pista')}${p.l ? ', ' + fmtN(p.l) + ' m' : ''}</small>`;
    l.bindTooltip(txt, { className: 'et et-pista', sticky: true, direction: 'top', offset: [0, -8] });
    l.on('mouseover', () => l.setStyle({ weight: 7 })).on('mouseout', () => l.setStyle({ weight: 4 }));
    anima(casing, i * paso); anima(l, i * paso);
  });
  d.remontes.forEach((r, i) => {
    const delay = 400 + (lineas.length + i) * paso;
    L.polyline(r.c, { color: '#ffffff', weight: 5, opacity: 0.9, interactive: false }).addTo(capaPistas);
    const l = L.polyline(r.c, { color: '#1b2433', weight: 2.5, className: reduce ? '' : 'cable-anim' }).addTo(capaPistas);
    l.bindTooltip(`${esc(r.n || NOMBRE_REMONTE[r.t] || 'Remonte')}<small>${esc(NOMBRE_REMONTE[r.t] || 'Remonte')}${r.l ? ', ' + fmtN(r.l) + ' m' : ''}</small>`, { className: 'et et-pista', sticky: true, direction: 'top', offset: [0, -8] });
    for (const pt of [r.c[0], r.c[r.c.length - 1]]) {
      const cm = L.circleMarker(pt, { radius: 4, color: '#1b2433', weight: 2, fillColor: '#ffffff', fillOpacity: 1, interactive: false }).addTo(capaPistas);
      if (!reduce && cm._path) { cm._path.style.opacity = 0; cm._path.style.transition = 'opacity .4s'; setTimeout(() => { if (cm._path) cm._path.style.opacity = 1; }, delay); }
    }
    if (!reduce && l._path) { l._path.style.opacity = 0; l._path.style.transition = 'opacity .5s'; setTimeout(() => { if (l._path) l._path.style.opacity = 1; }, delay); }
  });
  $('#leyenda').hidden = false;
}

/* ================= Listado ================= */
const filtros = Object.assign({ tipo: '', cord: '', q: '', orden: 'nombre', ocultar: false, tab: 'precios' }, lee('filtros', {}));
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function miniBarra(e) {
  const p = e.pistas || {};
  const partes = [['verde', p.verdes], ['azul', p.azules], ['roja', p.rojas], ['negra', p.negras]].filter(([, n]) => n > 0);
  if (!partes.length) return '';
  return `<span class="mini" aria-hidden="true">${partes.map(([c, n]) => `<i style="flex:${n};background:var(--${c})"></i>`).join('')}</span>`;
}
function tarjeta(e, i) {
  const t = temporadaDe(e);
  const pr = precioRef(e);
  return `<li><button type="button" class="tarjeta${filtros.sel === e.id ? ' activa' : ''}" data-id="${esc(e.id)}" style="--i:${Math.min(i, 30)}">
    <span class="t-nom">${esc(e.nombre)}${e.tipo === 'nordica' ? '<span class="chip nordica">Nórdica</span>' : e.tipo === 'indoor' ? '<span class="chip">Cubierta</span>' : ''}</span>
    <span class="t-lug">${esc([e.provincia, e.comunidad].filter(Boolean).join(', '))}</span>
    <span class="t-precio">${pr ? `<b>${esc(fmtE(pr))}</b><small>adulto, 1 día</small>` : '<small>Sin precio</small>'}</span>
    <span class="t-datos">${e.km_esquiables ? `<span><b>${esc(fmtN(e.km_esquiables))}</b> km</span>` : ''}${cotaMax(e) ? `<span><b>${esc(fmtN(cotaMax(e)))}</b> m</span>` : ''}<span class="chip ${t.cls}">${esc(t.txt)}</span></span>
    ${miniBarra(e)}
  </button></li>`;
}
function filtradas() {
  const q = norm(filtros.q);
  let r = EST.filter(e =>
    (!filtros.tipo || e.tipo === filtros.tipo) &&
    (!filtros.cord || e.cordillera === filtros.cord) &&
    (!filtros.ocultar || e.estado !== 'cerrada') &&
    (!q || norm([e.nombre, e.provincia, e.comunidad, e.localidad, e.cordillera].join(' ')).includes(q)));
  const nulosAlFinal = (a, b, f, asc) => { const x = f(a), y = f(b); if (x == null) return 1; if (y == null) return -1; return asc ? x - y : y - x; };
  const ord = {
    nombre: (a, b) => a.nombre.localeCompare(b.nombre, 'es'),
    km: (a, b) => nulosAlFinal(a, b, e => e.km_esquiables, false),
    cota: (a, b) => nulosAlFinal(a, b, cotaMax, false),
    precio: (a, b) => nulosAlFinal(a, b, precioRef, true),
  }[filtros.orden] || (() => 0);
  return r.sort(ord);
}
function pintaLista() {
  const r = filtradas();
  $('#lista').innerHTML = r.length ? r.map(tarjeta).join('') : '<li class="vacio">Ninguna estación coincide con la búsqueda.</li>';
  $('#cuenta').textContent = r.length === 1 ? '1 estación' : `${r.length} estaciones`;
  const visibles = new Set(r.map(e => e.id));
  for (const [id, m] of Object.entries(marcadores)) {
    const el = m.getElement(); if (el) el.style.display = visibles.has(id) || filtros.sel === id ? '' : 'none';
  }
  guarda('filtros', { tipo: filtros.tipo, cord: filtros.cord, orden: filtros.orden, ocultar: filtros.ocultar, tab: filtros.tab });
}
function controles() {
  const cords = [...new Set(EST.map(e => e.cordillera).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  $('#f-cord').insertAdjacentHTML('beforeend', cords.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join(''));
  $('#f-cord').value = filtros.cord;
  $('#f-orden').value = filtros.orden;
  $('#f-cerradas').checked = filtros.ocultar;
  $$('#f-tipo button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.v === filtros.tipo)));
  $('#q').addEventListener('input', ev => { filtros.q = ev.target.value; pintaLista(); });
  $('#f-cord').addEventListener('change', ev => { filtros.cord = ev.target.value; pintaLista(); });
  $('#f-orden').addEventListener('change', ev => { filtros.orden = ev.target.value; pintaLista(); });
  $('#f-cerradas').addEventListener('change', ev => { filtros.ocultar = ev.target.checked; pintaLista(); });
  $('#f-tipo').addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b) return;
    filtros.tipo = b.dataset.v;
    $$('#f-tipo button').forEach(x => x.setAttribute('aria-checked', String(x === b)));
    pintaLista();
  });
  $('#f-tipo').addEventListener('keydown', ev => {
    if (!['ArrowLeft', 'ArrowRight'].includes(ev.key)) return;
    const bs = $$('#f-tipo button'); const i = bs.findIndex(b => b.getAttribute('aria-checked') === 'true');
    const n = bs[(i + (ev.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length]; n.click(); n.focus();
  });
  $('#lista').addEventListener('click', ev => { const b = ev.target.closest('.tarjeta'); if (b) abrir(b.dataset.id); });
  $('#volver').addEventListener('click', () => volver());
  $('#ver-todo').addEventListener('click', () => volver());
}

/* ================= Ficha ================= */
function filaPrecio(it) {
  return `<tr><td>${esc(it.concepto)}${it.nota ? `<small>${esc(it.nota)}</small>` : ''}</td><td class="pr">${it.precio == null ? '<span class="sin">Consultar</span>' : esc(fmtE(it.precio))}</td></tr>`;
}
function tablaPrecios(titulo, items) {
  return `<h3>${esc(titulo)}</h3>${items?.length
    ? `<table class="precios"><tbody>${items.map(filaPrecio).join('')}</tbody></table>`
    : '<p class="nota">La estación no publica estas tarifas: consúltalas en taquilla o en su web.</p>'}`;
}
const MAX_TICKET = 8;
function tabPrecios(e) {
  const p = e.precios || {};
  const ff = p.forfait || [];
  const temp = p.temporada || 'sin dato';
  return `${temp !== '2026-27' ? `<p class="aviso">Precios de la temporada ${esc(temp)}: son los últimos publicados por la estación${e.estado === 'cerrada' ? ' antes de cerrar' : ''}.</p>` : ''}
    <div class="forfait">
      <div class="ff-cab"><span>Forfait</span><span>Temporada ${esc(temp)}</span></div>
      <div class="ff-tit">${esc(e.nombre)}</div>
      <div class="ff-filas">${ff.length ? ff.slice(0, MAX_TICKET).map(it => `<div><span>${esc(it.concepto)}${it.nota ? `<small>${esc(it.nota)}</small>` : ''}</span><b>${esc(fmtE(it.precio))}</b></div>`).join('') : '<div><span>Sin tarifa pública de forfait</span><b>–</b></div>'}</div>
      <div class="codigo" aria-hidden="true"></div>
    </div>
    ${ff.length > MAX_TICKET ? `<details class="mas"><summary>Ver ${ff.length - MAX_TICKET} tarifas de forfait más (varios días, temporada y promociones)</summary><table class="precios"><tbody>${ff.slice(MAX_TICKET).map(filaPrecio).join('')}</tbody></table></details>` : ''}
    ${tablaPrecios('Alquiler de material', p.alquiler)}
    ${tablaPrecios('Escuela de esquí', p.escuela)}
    ${tablaPrecios('Otros servicios', p.otros)}`;
}
function tabHorario(e) {
  const t = temporadaDe(e), h = e.horario || {};
  let prog = '';
  if (t.ini && t.fin && hoy >= t.ini && hoy <= t.fin) {
    const k = (hoy - t.ini) / (t.fin - t.ini);
    prog = `<div class="progreso" title="Temporada transcurrida: ${Math.round(k * 100)} %"><i style="width:${(k * 100).toFixed(1)}%"></i></div>`;
  }
  return `<h3>Temporada</h3>
    <div class="temporada">
      <div><small>Apertura prevista</small><b>${esc(fmtD(t.ini))}</b></div>
      <span class="flecha" aria-hidden="true">→</span>
      <div class="fin"><small>Cierre previsto</small><b>${esc(fmtD(t.fin))}</b></div>
      ${prog}
    </div>
    ${e.temporada?.nota ? `<p class="nota">${esc(e.temporada.nota)}</p>` : ''}
    <h3>Horario</h3>
    <div class="horas">
      <div class="hora"><b>${esc(h.remontes || 'Sin dato')}</b><span>Remontes</span></div>
      <div class="hora"><b>${esc(h.taquillas || 'Sin dato')}</b><span>Taquillas</span></div>
    </div>
    ${h.nota ? `<p class="nota">${esc(h.nota)}</p>` : ''}
    ${e.estado_nota ? `<p class="aviso">${esc(e.estado_nota)}</p>` : ''}`;
}
function tabPlano(e) {
  const m = e.mapa_pistas || {};
  const img = url(m.imagen), pdf = url(m.pdf), pag = url(m.pagina);
  const osm = IDX[e.id];
  const mb = kb => kb ? (kb / 1024).toLocaleString('es-ES', { maximumFractionDigits: 1 }) + ' MB' : '';
  const pesado = img && m.imagen_kb > 4096;
  return `${img ? `<button type="button" class="plano" id="plano" data-src="${esc(img)}" data-pesado="${pesado ? 1 : ''}" aria-label="${pesado ? 'Cargar' : 'Ampliar'} el plano oficial de ${esc(e.nombre)}"><span class="cargando">${pesado ? `Plano oficial en alta resolución (${esc(mb(m.imagen_kb))}). Pulsa para cargarlo.` : 'Cargando plano oficial…'}</span><img ${pesado ? '' : `src="${esc(img)}"`} alt="Plano oficial de pistas de ${esc(e.nombre)}" loading="lazy" referrerpolicy="no-referrer" hidden></button>`
      : '<p class="nota">La estación no ofrece una imagen directa de su plano: ábrelo en su web con los botones de abajo.</p>'}
    <div class="botones">
      ${pdf ? `<a class="boton pri" href="${esc(pdf)}" target="_blank" rel="noopener">Plano en PDF${m.pdf_kb ? ` (${esc(mb(m.pdf_kb))})` : ''}</a>` : ''}
      ${pag ? `<a class="boton${pdf ? '' : ' pri'}" href="${esc(pag)}" target="_blank" rel="noopener">Página oficial del plano</a>` : ''}
      ${osm ? '<button type="button" class="boton" id="encuadra">Ver el trazado en el mapa</button>' : ''}
    </div>
    ${osm ? `<p class="nota">En el mapa se dibujan ${fmtN(osm.pistas)} tramos de pista y ${fmtN(osm.remontes)} remontes según OpenStreetMap. Pasa el cursor por encima para ver su nombre y longitud.</p>` : '<p class="nota">OpenStreetMap aún no tiene trazadas las pistas de esta estación.</p>'}`;
}
function tabInfo(e) {
  const c = e.contacto || {};
  const web = url(c.web);
  return `<h3>Servicios</h3>
    <div class="servicios">${(e.servicios || []).map(s => `<span class="chip">${esc(s)}</span>`).join('') || '<span class="nota">Sin datos</span>'}</div>
    <h3>Contacto</h3>
    <p>${web ? `<a href="${esc(web)}" target="_blank" rel="noopener">${esc(web.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>` : 'Web no disponible'}${c.telefono ? `<br>Teléfono: <span style="white-space:nowrap">${esc(c.telefono)}</span>` : ''}</p>
    ${e.canones_nieve ? `<p class="nota">${fmtN(e.canones_nieve)} cañones de nieve.</p>` : ''}
    ${e.notas ? `<h3>Notas</h3><p class="nota">${esc(e.notas)}</p>` : ''}
    <h3>Fuentes</h3>
    <ul class="fuentes">${(e.fuentes || []).map(u => url(u) ? `<li><a href="${esc(u)}" target="_blank" rel="noopener">${esc(u)}</a></li>` : '').join('')}</ul>
    <p class="nota">Datos consultados el ${esc(fmtD(parseD(e.fecha_consulta)))}. Fiabilidad estimada: ${esc(e.confianza || 'sin valorar')}.</p>`;
}
const TABS = [['precios', 'Precios'], ['horario', 'Horario'], ['plano', 'Plano'], ['info', 'Información']];
function ficha(e) {
  const t = temporadaDe(e);
  const p = e.pistas || {};
  const alt = e.altitud || {};
  const nord = e.tipo === 'nordica';
  const desn = alt.max != null && alt.min != null ? alt.max - alt.min : null;
  const ESC = 3500;
  const partes = [['verde', 'Verdes', p.verdes], ['azul', 'Azules', p.azules], ['roja', 'Rojas', p.rojas], ['negra', 'Negras', p.negras]].filter(x => x[2] > 0);
  const totPartes = partes.reduce((s, x) => s + x[2], 0);
  const stats = [
    [nord ? 'Km de circuitos' : 'Km esquiables', e.km_esquiables, 'km'],
    [nord ? 'Circuitos' : 'Pistas', p.total, ''],
    ['Remontes', e.remontes, ''],
    ['Desnivel', desn, 'm'],
  ];
  return `<div class="f-cab">
      <h2>${esc(e.nombre)}</h2>
      <p class="f-lug">${esc([e.localidad, e.provincia, e.comunidad].filter(Boolean).join(', '))}${e.cordillera ? `. ${esc(e.cordillera)}` : ''}</p>
      <div class="f-chips"><span class="chip ${t.cls}">${esc(t.txt)}</span><span class="chip ${nord ? 'nordica' : ''}">${esc(TIPO[e.tipo] || 'Esquí')}</span>${e.precios?.temporada ? `<span class="chip">Precios ${esc(e.precios.temporada)}</span>` : ''}</div>
    </div>
    <dl class="f-stats">${stats.map(([k, v, u]) => `<div><dt>${esc(k)}</dt><dd><span data-v="${v ?? ''}">${v == null ? '–' : '0'}</span>${u && v != null ? `<small>${u}</small>` : ''}</dd></div>`).join('')}</dl>
    ${alt.max ? `<div class="bloque"><h3>Cotas</h3>
      <div class="cota" role="img" aria-label="Cota mínima ${fmtN(alt.min)} metros, máxima ${fmtN(alt.max)} metros">
        <span class="cota-max">escala 0–${fmtN(ESC)} m</span>
        <span class="cota-eje"></span>
        <span class="cota-rango" style="left:${((alt.min || 0) / ESC * 100).toFixed(2)}%;width:${(((alt.max - (alt.min || 0)) / ESC) * 100).toFixed(2)}%"></span>
        <span class="cota-et ini" style="left:${((alt.min || 0) / ESC * 100).toFixed(2)}%">${fmtN(alt.min)} m</span>
        <span class="cota-et fin${alt.max / ESC > 0.85 ? ' dcha' : ''}" style="left:${(alt.max / ESC * 100).toFixed(2)}%">${fmtN(alt.max)} m</span>
      </div></div>` : ''}
    ${totPartes ? `<div class="bloque"><h3>${nord ? 'Circuitos por dificultad' : 'Pistas por dificultad'}</h3>
      <div class="seg-bar" role="img" aria-label="${esc(partes.map(x => `${x[2]} ${x[1].toLowerCase()}`).join(', '))}">${partes.map(([c, , n], i) => `<span class="${c === 'negra' ? 'n' : ''}" style="flex:${n};background:var(--${c});--i:${i}">${n / totPartes > 0.07 ? n : ''}</span>`).join('')}</div>
      <div class="seg-ley">${partes.map(([c, nom, n]) => `<span><i style="--c:var(--${c})"></i>${nom}: ${n}</span>`).join('')}${p.otras ? `<span>${esc(p.otras)}</span>` : ''}</div></div>` : ''}
    <div class="tabs" role="tablist">${TABS.map(([k, n]) => `<button type="button" role="tab" id="tab-${k}" aria-controls="tp-${k}" aria-selected="${filtros.tab === k}" tabindex="${filtros.tab === k ? 0 : -1}">${n}</button>`).join('')}</div>
    ${TABS.map(([k]) => `<div class="tabpanel" role="tabpanel" id="tp-${k}" aria-labelledby="tab-${k}" ${filtros.tab === k ? '' : 'hidden'}>${{ precios: tabPrecios, horario: tabHorario, plano: tabPlano, info: tabInfo }[k](e)}</div>`).join('')}`;
}
function activaFicha(e) {
  const cont = $('#detalle');
  $$('.f-stats dd span[data-v]', cont).forEach(s => { if (s.dataset.v !== '') cuenta(s, +s.dataset.v); });
  const tabs = $$('.tabs button', cont);
  const elige = b => {
    const k = b.id.replace('tab-', '');
    filtros.tab = k; guarda('filtros', { ...filtros, q: undefined, sel: undefined });
    tabs.forEach(x => { const on = x === b; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; $('#' + x.getAttribute('aria-controls')).hidden = !on; });
  };
  tabs.forEach(b => b.addEventListener('click', () => elige(b)));
  $('.tabs', cont).addEventListener('keydown', ev => {
    if (!['ArrowLeft', 'ArrowRight'].includes(ev.key)) return;
    const i = tabs.findIndex(b => b.getAttribute('aria-selected') === 'true');
    const n = tabs[(i + (ev.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    elige(n); n.focus();
  });
  const plano = $('#plano', cont);
  if (plano) {
    const img = $('img', plano);
    img.addEventListener('load', () => { img.hidden = false; $('.cargando', plano)?.remove(); });
    img.addEventListener('error', () => { plano.outerHTML = '<p class="nota">No se pudo cargar la imagen del plano desde la web de la estación: ábrelo con los botones de abajo.</p>'; });
    plano.addEventListener('click', () => {
      if (!img.getAttribute('src')) { img.src = plano.dataset.src; $('.cargando', plano).textContent = 'Cargando plano oficial…'; return; }
      if (!img.hidden) abreVisor(img.src, img.alt);
    });
  }
  $('#encuadra', cont)?.addEventListener('click', () => {
    if (innerWidth <= 760) app.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
    if (boundsPistas) map.flyToBounds(boundsPistas, { padding: [30, 30], maxZoom: 15, duration: reduce ? 0 : 1 });
  });
}

/* ================= Navegación ================= */
let token = 0;
const ponHash = h => { try { history.pushState(null, '', h || location.pathname + location.search); } catch { location.hash = h; } };
async function abrir(id, { scroll = true, push = true } = {}) {
  const e = porId[id]; if (!e) return;
  const mio = ++token;
  filtros.sel = id;
  $$('.tarjeta').forEach(b => b.classList.toggle('activa', b.dataset.id === id));
  for (const [k, m] of Object.entries(marcadores)) m.getElement()?.querySelector('.mk')?.classList.toggle('activo', k === id);
  const lista = $('#vista-lista'), det = $('#vista-detalle');
  $('#detalle').innerHTML = ficha(e);
  activaFicha(e);
  lista.hidden = true; det.hidden = false;
  det.classList.remove('entra'); void det.offsetWidth; det.classList.add('entra');
  det.scrollTop = 0;
  $('#ver-todo').hidden = false;
  if (push && decodeURIComponent(location.hash.slice(1)) !== id) ponHash('#' + id);
  document.title = `${e.nombre} · Estaciones de esquí de España`;
  if (scroll && innerWidth <= 760) app.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  else if (scroll && app.getBoundingClientRect().top < -50) app.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });

  quitaPistas();
  ponBase('Topográfico');
  const d = await cargaPistas(id);
  if (mio !== token) return;
  map.invalidateSize();
  const c = e.coordenadas ? L.latLng(e.coordenadas.lat, e.coordenadas.lng) : null;
  const pts = d ? [...d.pistas, ...d.remontes].flatMap(x => x.c) : [];
  boundsPistas = pts.length ? L.latLngBounds(pts) : null;
  const dibuja = () => { if (mio === token && d && (d.pistas.length || d.remontes.length)) dibujaPistas(d); };
  if (reduce) {
    map.stop();
    if (boundsPistas) map.fitBounds(boundsPistas, { padding: [30, 30], maxZoom: 15, animate: false }); else if (c) map.setView(c, 13, { animate: false });
    dibuja(); return;
  }
  map.once('moveend', () => setTimeout(dibuja, 80));
  if (boundsPistas) map.flyToBounds(boundsPistas, { padding: [30, 30], maxZoom: 15, duration: 1.6 });
  else if (c) map.flyTo(c, 13, { duration: 1.6 });
  else dibuja();
}
function volver({ push = true } = {}) {
  token++;
  filtros.sel = null;
  quitaPistas();
  for (const m of Object.values(marcadores)) m.getElement()?.querySelector('.mk')?.classList.remove('activo');
  const lista = $('#vista-lista'), det = $('#vista-detalle');
  det.hidden = true; lista.hidden = false;
  lista.classList.remove('entra'); void lista.offsetWidth; lista.classList.add('entra');
  $('#ver-todo').hidden = true;
  $$('.tarjeta').forEach(b => b.classList.remove('activa'));
  if (push && location.hash) ponHash('');
  document.title = 'Estaciones de esquí de España';
  ponBase('Mapa');
  pintaLista();
  encuadraEspana();
}
function sincroniza() {
  const id = decodeURIComponent(location.hash.slice(1));
  if (porId[id]) { if (filtros.sel !== id) abrir(id, { push: false }); }
  else if (filtros.sel) volver({ push: false });
}
addEventListener('popstate', sincroniza);
addEventListener('hashchange', sincroniza);
addEventListener('keydown', ev => {
  if (ev.key !== 'Escape') return;
  if (!$('#visor').hidden) cierraVisor(); else if (filtros.sel) volver();
});

/* ================= Comparador ================= */
function comparador() {
  // Precio del forfait de adulto
  const conPrecio = EST.filter(e => e.tipo === 'alpina' && comparable(e)).sort((a, b) => precioRef(a) - precioRef(b));
  const max = Math.max(...conPrecio.map(precioRef), 1);
  if (conPrecio.length > 1) {
    const a = conPrecio[0], z = conPrecio[conPrecio.length - 1];
    $('#t-precio').textContent = `Un día de esquí alpino cuesta de ${fmtE(precioRef(a))} en ${a.nombre} a ${fmtE(precioRef(z))} en ${z.nombre}`;
  }
  $('#g-precio').innerHTML = conPrecio.map((e, i) => `<button type="button" class="fb" role="listitem" data-id="${esc(e.id)}" title="${esc(e.nombre + ': ' + (e.forfait_ref.concepto || ''))}" style="--i:${i}">
      <span class="fb-n">${esc(e.nombre)}</span>
      <span class="fb-t"><span class="fb-b${i === 0 ? ' min' : ''}" style="width:calc((100% - 4.2em) * ${(precioRef(e) / max).toFixed(4)})"></span><span class="fb-v">${esc(fmtE(precioRef(e)))}</span></span>
    </button>`).join('') || '<p class="nota">Sin precios disponibles.</p>';

  // Cotas
  const alp = EST.filter(e => e.tipo === 'alpina' && e.estado === 'operativa' && e.altitud?.max && e.altitud?.min).sort((a, b) => b.altitud.max - a.altitud.max);
  const ESC = 3500;
  if (alp.length) {
    const top1 = alp[0];
    $('#t-cota').textContent = `${top1.nombre} lleva el esquí hasta los ${fmtN(top1.altitud.max)} m`;
  }
  $('#esc-cota').innerHTML = [0, 1000, 2000, 3000].map(v => `<span style="left:${(v / ESC * 100).toFixed(2)}%">${fmtN(v)} m</span>`).join('');
  $('#g-cota').innerHTML = alp.map((e, i) => {
    const l = e.altitud.min / ESC * 100, w = (e.altitud.max - e.altitud.min) / ESC * 100;
    return `<button type="button" class="fb" role="listitem" data-id="${esc(e.id)}" title="${esc(`${e.nombre}: de ${fmtN(e.altitud.min)} a ${fmtN(e.altitud.max)} m`)}" style="--i:${i}">
      <span class="fb-n">${esc(e.nombre)}</span>
      <span class="fb-t"><span class="fb-r${i === 0 ? ' top' : ''}" style="left:${l.toFixed(2)}%;width:${w.toFixed(2)}%"></span><span class="fb-rv" style="left:calc(${(l + w).toFixed(2)}% + 6px)">${esc(fmtN(e.altitud.max))}</span></span>
    </button>`;
  }).join('');

  for (const g of ['#g-precio', '#g-cota']) {
    $(g).addEventListener('click', ev => { const b = ev.target.closest('.fb'); if (b) abrir(b.dataset.id); });
  }
  // Las barras están completas desde el inicio; al entrar en pantalla se redibujan creciendo.
  if (!reduce && 'IntersectionObserver' in window) {
    const ioBarras = new IntersectionObserver(ens => {
      for (const en of ens) {
        if (!en.isIntersecting) continue;
        ioBarras.unobserve(en.target);
        const bs = $$('.fb-b, .fb-r', en.target);
        bs.forEach(b => { b.style.transition = 'none'; b.style.transform = 'scaleX(0)'; });
        void en.target.offsetWidth;
        bs.forEach((b, i) => { b.style.transition = `transform .9s cubic-bezier(.2,.8,.2,1) ${Math.min(i * 30, 900)}ms`; b.style.transform = ''; });
      }
    }, { threshold: 0.2 });
    ioBarras.observe($('#g-precio')); ioBarras.observe($('#g-cota'));
  }
}

/* ---- Tabla ---- */
const tablaOrden = { k: 'nombre', asc: true };
function pintaTabla() {
  const val = {
    nombre: e => e.nombre, comunidad: e => e.comunidad || '', tipo: e => e.tipo, km: e => e.km_esquiables, pistas: e => e.pistas?.total,
    remontes: e => e.remontes, cota: cotaMax, precio: precioRef, inicio: e => e.temporada?.inicio_previsto || null, estado: e => temporadaDe(e).txt,
    
  };
  const f = val[tablaOrden.k];
  const filas = EST.slice().sort((a, b) => {
    const x = f(a), y = f(b);
    if (x == null || x === '') return 1; if (y == null || y === '') return -1;
    const r = typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'es');
    return tablaOrden.asc ? r : -r;
  });
  $('#tabla tbody').innerHTML = filas.map(e => `<tr data-id="${esc(e.id)}" tabindex="0">
    <td>${esc(e.nombre)}</td><td>${esc(e.comunidad)}</td><td>${esc({ alpina: 'Alpina', nordica: 'Nórdica', indoor: 'Cubierta' }[e.tipo] || '')}</td>
    <td class="num">${esc(fmtN(e.km_esquiables))}</td><td class="num">${esc(fmtN(e.pistas?.total))}</td><td class="num">${esc(fmtN(e.remontes))}</td>
    <td class="num">${cotaMax(e) ? esc(fmtN(cotaMax(e))) + ' m' : '–'}</td><td class="num">${precioRef(e) ? esc(fmtE(precioRef(e))) : '–'}</td>
    <td>${esc(e.temporada?.inicio_previsto ? fmtD(parseD(e.temporada.inicio_previsto)) : '–')}</td><td>${esc(temporadaDe(e).txt)}</td></tr>`).join('');
  $$('#tabla th').forEach(th => { if (th.dataset.k === tablaOrden.k) th.setAttribute('aria-sort', tablaOrden.asc ? 'ascending' : 'descending'); else th.removeAttribute('aria-sort'); });
}
function tabla() {
  $('#tabla thead').addEventListener('click', ev => {
    const th = ev.target.closest('th'); if (!th) return;
    tablaOrden.asc = tablaOrden.k === th.dataset.k ? !tablaOrden.asc : !['km', 'pistas', 'remontes', 'cota'].includes(th.dataset.k);
    tablaOrden.k = th.dataset.k; pintaTabla();
  });
  const ir = tr => tr && abrir(tr.dataset.id);
  $('#tabla tbody').addEventListener('click', ev => ir(ev.target.closest('tr')));
  $('#tabla tbody').addEventListener('keydown', ev => { if (ev.key === 'Enter') ir(ev.target.closest('tr')); });
  pintaTabla();
}

/* ================= Visor de planos ================= */
const visor = $('#visor'), vimg = $('#visor-img'), lienzo = $('#visor-lienzo');
let vz = { s: 1, x: 0, y: 0 }, ptrs = new Map(), ultimo = null, dist0 = 0, s0 = 1;
const aplica = () => { vimg.style.transform = `translate(${vz.x}px,${vz.y}px) scale(${vz.s})`; };
function zoomEn(px, py, f) {
  const r = vimg.getBoundingClientRect();
  const ox = r.left - vz.x, oy = r.top - vz.y; // origen sin transformar
  const ns = Math.max(1, Math.min(8, vz.s * f));
  const k = ns / vz.s;
  vz.x = px - ox - (px - ox - vz.x) * k; vz.y = py - oy - (py - oy - vz.y) * k; vz.s = ns;
  if (ns === 1) vz.x = vz.y = 0;
  aplica();
}
function abreVisor(src, alt) {
  vimg.src = src; vimg.alt = alt; vz = { s: 1, x: 0, y: 0 }; aplica();
  visor.hidden = false; $('#visor-cerrar').focus();
}
function cierraVisor() { visor.hidden = true; vimg.removeAttribute('src'); $('#plano')?.focus(); }
$('#visor-cerrar').addEventListener('click', cierraVisor);
lienzo.addEventListener('wheel', ev => { ev.preventDefault(); zoomEn(ev.clientX, ev.clientY, ev.deltaY < 0 ? 1.2 : 1 / 1.2); }, { passive: false });
lienzo.addEventListener('dblclick', ev => zoomEn(ev.clientX, ev.clientY, vz.s > 2 ? 1 / vz.s : 2.5));
lienzo.addEventListener('pointerdown', ev => { lienzo.setPointerCapture(ev.pointerId); ptrs.set(ev.pointerId, ev); ultimo = ev; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; dist0 = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); s0 = vz.s; } });
lienzo.addEventListener('pointermove', ev => {
  if (!ptrs.has(ev.pointerId)) return;
  ptrs.set(ev.pointerId, ev);
  if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    zoomEn((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2, (s0 * d / dist0) / vz.s);
  } else if (ultimo && vz.s > 1) {
    vz.x += ev.clientX - ultimo.clientX; vz.y += ev.clientY - ultimo.clientY; aplica();
  }
  ultimo = ev;
});
const suelta = ev => { ptrs.delete(ev.pointerId); ultimo = null; };
lienzo.addEventListener('pointerup', suelta); lienzo.addEventListener('pointercancel', suelta);
visor.addEventListener('click', ev => { if (ev.target === visor) cierraVisor(); });

/* ================= Arranque ================= */
if (!EST.length) {
  $('#lista').innerHTML = '<li class="vacio">No se encontraron los datos (data/estaciones.js).</li>';
} else {
  const fc = EST.map(e => e.fecha_consulta).filter(Boolean).sort().pop();
  if (fc) $('#fecha-consulta').textContent = fmtD(parseD(fc));
  cifras();
  controles();
  creaMarcadores();
  encuadraEspana(false);
  pintaLista();
  comparador();
  tabla();
  const id = decodeURIComponent(location.hash.slice(1));
  if (porId[id]) abrir(id, { scroll: false, push: false });
}
}
