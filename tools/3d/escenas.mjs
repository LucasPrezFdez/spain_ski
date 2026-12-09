// Escenas 3D: agrupa las pistas y remontes de cada estación por cercanía y fija el recuadro y la rejilla de cada grupo
// Uso: node tools/3d/escenas.mjs   →   data/escenas.json
import { proyeccion } from '../lib/geo.mjs';
import { slug } from '../../src/lib/texto.ts';
import { escribirJSON, estaciones, pistasDe, ruta } from './comun.mjs';

/** Dos elementos a menos de esta distancia (m) van en la misma escena. */
const UNION = 1200;
/** Margen alrededor de las pistas: el mayor de estos metros o esta fracción del lado mayor. */
const MARGEN_M = 800;
const MARGEN_F = 0.2;
/** Lado mayor de la malla, en celdas; la lámina tiene 4 píxeles por celda (≤ 2048). */
const CELDAS = 511;
/** Celda mínima: la del MDT05 del IGN. */
const CELDA_MIN = 5;
/** Un grupo sin remontes, con menos de esta longitud y menor que esta fracción del principal es un elemento suelto. */
const SUELTO_M = 1000;
const SUELTO_F = 0.1;

/** Escenas con nombre propio cuando una estación tiene varias: nombre → una pista o remonte que está en ella. */
const NOMBRES = {
  'formigal-panticosa': { Formigal: 'Sarrios', Panticosa: 'Ibón I' },
  'larra-belagua': { 'El Ferial': 'Pista 5 Azul El Ferial - Zampori', 'La Contienda': 'Pista Azul de La Contienda' },
};
/** Sin visor 3D aunque tengan trazado. */
const SIN_ESCENA = new Set(['madrid-snowzone']);

function distPuntoSeg(p, a, b) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    l = dx * dx + dy * dy;
  let t = l ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
/** Distancia mínima entre dos líneas (o puntos) en metros locales. */
function distLineas(A, B) {
  let m = Infinity;
  for (const p of A) for (let i = 1; i < B.length; i++) m = Math.min(m, distPuntoSeg(p, B[i - 1], B[i]));
  for (const p of B) for (let i = 1; i < A.length; i++) m = Math.min(m, distPuntoSeg(p, A[i - 1], A[i]));
  if (A.length === 1 || B.length === 1)
    for (const p of A) for (const q of B) m = Math.min(m, Math.hypot(p[0] - q[0], p[1] - q[1]));
  return m;
}
const caja = (pts) => {
  const xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
const separadas = (a, b, d) => a[0] - b[2] > d || b[0] - a[2] > d || a[1] - b[3] > d || b[1] - a[3] > d;
const red = (x, n = 1) => Math.round(x * 10 ** n) / 10 ** n;

const salida = [];
for (const est of estaciones()) {
  if (SIN_ESCENA.has(est.id) || !est.coordenadas) continue;
  const datos = pistasDe(est.id);
  const elementos = [
    ...datos.pistas.map((p) => ({ ...p, clase: 'pista' })),
    ...datos.remontes.map((r) => ({ ...r, clase: 'remonte' })),
  ];
  if (!elementos.length) continue;

  // Proyección provisional centrada en la estación, solo para agrupar
  const pr = proyeccion([est.coordenadas.lat, est.coordenadas.lng]);
  for (const el of elementos) {
    el.xy = el.c.map(pr.aXY);
    el.caja = caja(el.xy);
  }
  const padre = elementos.map((_, i) => i);
  const raizDe = (i) => (padre[i] === i ? i : (padre[i] = raizDe(padre[i])));
  for (let i = 0; i < elementos.length; i++)
    for (let j = i + 1; j < elementos.length; j++) {
      if (raizDe(i) === raizDe(j) || separadas(elementos[i].caja, elementos[j].caja, UNION)) continue;
      if (distLineas(elementos[i].xy, elementos[j].xy) <= UNION) padre[raizDe(i)] = raizDe(j);
    }
  const grupos = new Map();
  elementos.forEach((el, i) => {
    const r = raizDe(i);
    if (!grupos.has(r)) grupos.set(r, []);
    grupos.get(r).push(el);
  });
  const largo = (g) => g.reduce((s, el) => s + el.l, 0);
  const ordenados = [...grupos.values()].sort((a, b) => largo(b) - largo(a));
  const principal = largo(ordenados[0]);
  const validos = ordenados.filter(
    (g, i) =>
      i === 0 || g.some((el) => el.clase === 'remonte') || largo(g) >= SUELTO_M || largo(g) >= principal * SUELTO_F,
  );
  for (const g of ordenados.filter((g) => !validos.includes(g)))
    console.log(`${est.id}: se descarta un elemento suelto (${g.map((el) => el.n || el.id).join(', ')})`);

  const nombres = NOMBRES[est.id];
  if (validos.length > 1 && !nombres)
    throw new Error(`${est.id} tiene ${validos.length} escenas sin nombre en NOMBRES`);
  for (const g of validos) {
    let nombre = null;
    if (validos.length > 1) {
      nombre = Object.keys(nombres).find((n) => g.some((el) => el.n === nombres[n]));
      if (!nombre) throw new Error(`${est.id}: no se reconoce una escena (${g.slice(0, 3).map((el) => el.n)})`);
    }
    // Recuadro con margen, en una proyección centrada en el propio grupo
    const [x0, y0, x1, y1] = caja(g.flatMap((el) => el.xy));
    const centro = pr.aLatLng([(x0 + x1) / 2, (y0 + y1) / 2]);
    const margen = Math.max(MARGEN_M, MARGEN_F * Math.max(x1 - x0, y1 - y0));
    const ancho = x1 - x0 + 2 * margen,
      alto = y1 - y0 + 2 * margen;
    const celda = Math.max(CELDA_MIN, Math.ceil((Math.max(ancho, alto) / CELDAS) * 2) / 2);
    const cx = Math.ceil(ancho / celda),
      cy = Math.ceil(alto / celda);
    const local = proyeccion(centro);
    const so = local.aLatLng([(-cx * celda) / 2, (-cy * celda) / 2]);
    const ne = local.aLatLng([(cx * celda) / 2, (cy * celda) / 2]);
    salida.push({
      id: nombre ? slug(nombre) : est.id,
      estacion: est.id,
      nombre,
      tipo: est.tipo,
      origen: centro.map((v) => red(v, 6)),
      /** Extensión en metros locales, centrada en el origen */
      x0: red((-cx * celda) / 2),
      y0: red((-cy * celda) / 2),
      celda,
      /** Nodos de la malla (celdas + 1) */
      nx: cx + 1,
      ny: cy + 1,
      /** Recuadro geográfico [sur, oeste, norte, este] */
      bbox: [so[0], so[1], ne[0], ne[1]].map((v) => red(v, 6)),
      pistas: g.filter((el) => el.clase === 'pista').map((el) => el.id),
      remontes: g.filter((el) => el.clase === 'remonte').map((el) => el.id),
    });
  }
}

const ids = salida.map((e) => e.id);
const repetido = ids.find((id, i) => ids.indexOf(id) !== i);
if (repetido) throw new Error(`Escena repetida: ${repetido}`);
escribirJSON(ruta('data', 'escenas.json'), salida, 1);
console.table(
  salida.map((e) => ({
    escena: e.id,
    km: `${red(((e.nx - 1) * e.celda) / 1000)} × ${red(((e.ny - 1) * e.celda) / 1000)}`,
    celda: e.celda,
    malla: `${e.nx} × ${e.ny}`,
    pistas: e.pistas.length,
    remontes: e.remontes.length,
  })),
);
