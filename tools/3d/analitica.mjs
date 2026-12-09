// Analítica de pistas y remontes medida sobre el relieve: cotas, desnivel, longitud real y pendiente.
// Alimenta la ficha 2D de cada estación (y el visor 3D). Necesita el relieve en la caché (tools/3d/relieve.mjs).
// Uso: node tools/3d/analitica.mjs [estación…]   →   data/analitica/<estación>.json
import fs from 'node:fs';
import { proyeccion } from '../lib/geo.mjs';
import { esDificultad } from '../../src/lib/dificultad.ts';
import { norm } from '../../src/lib/texto.ts';
import { altura, argumentos, escenas, escribirJSON, leerRejilla, pistasDe, ruta, rutaDetalle } from './comun.mjs';

/** Paso del perfil y ventana de la pendiente máxima, en metros horizontales. */
const PASO = 5;
const VENTANA = 100;
/** Oscilaciones menores que esto no cuentan como subida en los circuitos nórdicos. */
const HISTERESIS = 2;

/** Perfil de una línea: puntos cada PASO metros con su altura y la distancia horizontal acumulada. */
function perfil(xy, rejilla) {
  const pts = [];
  for (let i = 1; i < xy.length; i++) {
    const [ax, ay] = xy[i - 1],
      [bx, by] = xy[i];
    const l = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.ceil(l / PASO));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const t = k / n;
      pts.push([ax + (bx - ax) * t, ay + (by - ay) * t]);
    }
  }
  let d = 0;
  return pts.map((p, i) => {
    if (i) d += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
    return { x: p[0], y: p[1], z: altura(rejilla, p[0], p[1]), d };
  });
}

/** Medidas de un tramo orientado cuesta abajo. */
function medirBajada(pf) {
  if (pf[0].z < pf.at(-1).z)
    pf = pf
      .slice()
      .reverse()
      .map((p, i, a) => ({ ...p, d: a[0].d - p.d }));
  const horizontal = pf.at(-1).d;
  let real = 0,
    maxima = 0;
  for (let i = 1; i < pf.length; i++) real += Math.hypot(pf[i].d - pf[i - 1].d, pf[i].z - pf[i - 1].z);
  // Pendiente máxima: la mayor caída media en una ventana de VENTANA metros
  for (let i = 0, j = 0; i < pf.length; i++) {
    while (j < pf.length - 1 && pf[j].d - pf[i].d < VENTANA) j++;
    const dh = pf[j].d - pf[i].d;
    if (dh >= VENTANA * 0.9) maxima = Math.max(maxima, (pf[i].z - pf[j].z) / dh);
  }
  const caida = pf[0].z - pf.at(-1).z;
  // En pistas cortas, o si dos ventanas solapadas comparten un rellano, la media puede superar a la máxima
  if (horizontal) maxima = Math.max(maxima, caida / horizontal);
  return {
    salida: pf[0].z,
    llegada: pf.at(-1).z,
    caida,
    horizontal,
    real,
    maxima,
    // Dirección de bajada (para la orientación de la estación)
    dx: pf.at(-1).x - pf[0].x,
    dy: pf.at(-1).y - pf[0].y,
    min: Math.min(...pf.map((p) => p.z)),
    max: Math.max(...pf.map((p) => p.z)),
  };
}

/** Medidas de un circuito (nórdico o de trineo): cotas extremas y subida acumulada. */
function medirCircuito(pf) {
  let subida = 0,
    ref = pf[0].z,
    real = 0;
  for (let i = 1; i < pf.length; i++) {
    real += Math.hypot(pf[i].d - pf[i - 1].d, pf[i].z - pf[i - 1].z);
    const z = pf[i].z;
    if (z - ref >= HISTERESIS) {
      subida += z - ref;
      ref = z;
    } else if (ref - z >= HISTERESIS) ref = z;
  }
  return { min: Math.min(...pf.map((p) => p.z)), max: Math.max(...pf.map((p) => p.z)), subida, real };
}

const r0 = (x) => Math.round(x);
const pct = (x) => Math.round(x * 100);
const RUMBOS = ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'];

function analizar(estacion, suyas) {
  const datos = pistasDe(estacion);
  const pistas = new Map(datos.pistas.map((p) => [p.id, p]));
  const remontes = new Map(datos.remontes.map((r) => [r.id, r]));
  const grupos = new Map();
  const salidaRemontes = [];
  let cotaMin = Infinity,
    cotaMax = -Infinity,
    ox = 0,
    oy = 0;

  for (const esc of suyas) {
    const rejilla = leerRejilla(rutaDetalle(esc.id));
    const pr = proyeccion(esc.origen);
    for (const id of esc.pistas) {
      const p = pistas.get(id);
      if (p.a) continue; // las áreas (zonas de debutantes, snowparks) no tienen sentido de bajada
      const dificultad = esDificultad(p.d) ? p.d : 'sin-dato';
      const nombre = p.n.trim();
      const clave = nombre ? `${dificultad}|${norm(nombre)}` : `${dificultad}|#${id}`;
      if (!grupos.has(clave)) grupos.set(clave, { n: nombre, d: dificultad, ids: [], tramos: [] });
      const g = grupos.get(clave);
      const pf = perfil(p.c.map(pr.aXY), rejilla);
      const m = dificultad === 'nordica' || dificultad === 'trineo' ? medirCircuito(pf) : medirBajada(pf);
      g.ids.push(id);
      g.tramos.push(m);
      cotaMin = Math.min(cotaMin, m.min);
      cotaMax = Math.max(cotaMax, m.max);
      if (m.caida > 0) {
        ox += (m.dx / Math.hypot(m.dx, m.dy)) * m.caida;
        oy += (m.dy / Math.hypot(m.dx, m.dy)) * m.caida;
      }
    }
    for (const id of esc.remontes) {
      const r = remontes.get(id);
      const xy = r.c.map(pr.aXY);
      const a = altura(rejilla, ...xy[0]),
        b = altura(rejilla, ...xy.at(-1));
      let horizontal = 0;
      for (let i = 1; i < xy.length; i++) horizontal += Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]);
      const desnivel = Math.abs(b - a);
      const inclinada = Math.hypot(horizontal, desnivel);
      cotaMin = Math.min(cotaMin, a, b);
      cotaMax = Math.max(cotaMax, a, b);
      salidaRemontes.push({
        id,
        base: r0(Math.min(a, b)),
        cima: r0(Math.max(a, b)),
        desnivel: r0(desnivel),
        longitud: r0(inclinada),
        inclinacion: pct(desnivel / horizontal),
        // Velocidad media del trayecto (m/s), si OSM da la duración
        velocidad: r.dur ? Math.round((inclinada / r.dur) * 10) / 10 : undefined,
      });
    }
  }

  const salidaPistas = [...grupos.values()].map((g) => {
    if (g.d === 'nordica' || g.d === 'trineo') {
      return {
        n: g.n,
        d: g.d,
        ids: g.ids,
        min: r0(Math.min(...g.tramos.map((t) => t.min))),
        max: r0(Math.max(...g.tramos.map((t) => t.max))),
        subida: r0(g.tramos.reduce((s, t) => s + t.subida, 0)),
        longitud: r0(g.tramos.reduce((s, t) => s + t.real, 0)),
      };
    }
    const salida = Math.max(...g.tramos.map((t) => t.salida));
    const llegada = Math.min(...g.tramos.map((t) => t.llegada));
    const caida = g.tramos.reduce((s, t) => s + Math.max(t.caida, 0), 0);
    const horizontal = g.tramos.reduce((s, t) => s + t.horizontal, 0);
    return {
      n: g.n,
      d: g.d,
      ids: g.ids,
      salida: r0(salida),
      llegada: r0(llegada),
      desnivel: r0(salida - llegada),
      longitud: r0(g.tramos.reduce((s, t) => s + t.real, 0)),
      // Media ponderada por la longitud de cada tramo, en %
      media: pct(horizontal ? caida / horizontal : 0),
      maxima: pct(Math.max(...g.tramos.map((t) => t.maxima))),
    };
  });

  const azimut = (Math.atan2(ox, oy) * 180) / Math.PI;
  return {
    cotas: { min: r0(cotaMin), max: r0(cotaMax) },
    // Hacia dónde se baja, en grados desde el norte y en palabras
    orientacion:
      ox || oy
        ? { grados: r0((azimut + 360) % 360), rumbo: RUMBOS[Math.round(((azimut + 360) % 360) / 45) % 8] }
        : null,
    pistas: salidaPistas,
    remontes: salidaRemontes,
  };
}

const todas = escenas(argumentos());
const porEstacion = Map.groupBy(todas, (e) => e.estacion);
const resumen = [];
for (const [estacion, suyas] of porEstacion) {
  const falta = suyas.find((e) => !fs.existsSync(rutaDetalle(e.id)));
  if (falta) throw new Error(`Falta el relieve de ${falta.id}: node tools/3d/relieve.mjs ${estacion}`);
  const a = analizar(estacion, suyas);
  escribirJSON(ruta('data', 'analitica', `${estacion}.json`), a);
  const bajadas = a.pistas.filter((p) => p.desnivel != null);
  resumen.push({
    estacion,
    cotas: `${a.cotas.min}–${a.cotas.max}`,
    orientacion: a.orientacion?.rumbo ?? '–',
    grupos: a.pistas.length,
    'mayor desnivel': bajadas.length ? Math.max(...bajadas.map((p) => p.desnivel)) : '–',
    remontes: a.remontes.length,
  });
}
console.table(resumen);
