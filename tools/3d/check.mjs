// Comprobaciones de los datos 3D de cada estación; termina con error si alguna no se cumple.
// Uso: node tools/3d/check.mjs [estación…]   (sin argumentos, todas las que tienen manifiesto en public/3d)
import fs from 'node:fs';
import { proyeccion } from '../lib/geo.mjs';
import {
  altura,
  argumentos,
  escenas,
  estaciones,
  leerJSON,
  leerRejilla,
  pistasDe,
  ruta,
  rutaDetalle,
  rutaMalla,
} from './comun.mjs';

/** Umbrales del plan. */
const CUMBRE_M = 25;
const CUMBRE_PROPORCION = 0.9;
const COTA_M = 60;
const REMONTE_PROPORCION_MAX = 0.1;
const REMONTE_ACIERTOS = 0.8;
const HOLGURA_MIN = 3;
const INICIAL_KB = 550;
const FLECHA = 0.02;

const pct = (x) => `${Math.round(x * 100)} %`;
const ids = argumentos();
const conSalida = [...new Set(escenas(ids).map((e) => e.estacion))].filter((id) =>
  fs.existsSync(ruta('public', '3d', `${id}.json`)),
);
if (!conSalida.length) throw new Error('No hay ninguna estación con recursos 3D en public/3d');

let fallos = 0;
const filas = [];
const avisa = (estacion, prueba, ok, detalle) => {
  if (!ok) fallos++;
  filas.push({ estacion, prueba, resultado: ok ? 'bien' : 'MAL', detalle });
};

for (const estacion of conSalida) {
  const est = estaciones().find((e) => e.id === estacion);
  const manifiesto = leerJSON(ruta('public', '3d', `${estacion}.json`));
  const analitica = leerJSON(ruta('data', 'analitica', `${estacion}.json`));
  const datos = pistasDe(estacion);

  // 1. Cumbres de OSM con cota frente a nuestro relieve (el punto más alto a menos de 40 m)
  const difCumbres = [];
  for (const esc of escenas([estacion])) {
    const detalle = leerRejilla(rutaDetalle(esc.id));
    const pr = proyeccion(esc.origen);
    const ent = leerJSON(ruta('research', 'osm', 'entorno', `${esc.id}.json`));
    const ancho = (esc.nx - 1) * esc.celda,
      alto = (esc.ny - 1) * esc.celda;
    for (const c of ent.cumbres) {
      if (!c.ele) continue;
      const [x, y] = pr.aXY(c.p);
      if (x < esc.x0 + 50 || y < esc.y0 + 50 || x > esc.x0 + ancho - 50 || y > esc.y0 + alto - 50) continue;
      let max = -Infinity;
      for (let dy = -40; dy <= 40; dy += 5)
        for (let dx = -40; dx <= 40; dx += 5)
          if (dx * dx + dy * dy <= 1600) max = Math.max(max, altura(detalle, x + dx, y + dy));
      difCumbres.push({ n: c.nombre, dif: max - c.ele });
    }
  }
  if (difCumbres.length) {
    const buenas = difCumbres.filter((d) => Math.abs(d.dif) <= CUMBRE_M).length;
    const peores = difCumbres
      .filter((d) => Math.abs(d.dif) > CUMBRE_M)
      .sort((a, b) => Math.abs(b.dif) - Math.abs(a.dif))
      .slice(0, 3)
      .map((d) => `${d.n ?? 'sin nombre'} ${d.dif > 0 ? '+' : ''}${Math.round(d.dif)} m`);
    avisa(
      estacion,
      `cumbres a ±${CUMBRE_M} m`,
      buenas / difCumbres.length >= CUMBRE_PROPORCION,
      `${buenas} de ${difCumbres.length} (${pct(buenas / difCumbres.length)})${peores.length ? `; peores: ${peores.join(', ')}` : ''}`,
    );
  } else avisa(estacion, `cumbres a ±${CUMBRE_M} m`, true, 'sin cumbres con cota en OSM');

  // 2. Cotas medidas frente a las oficiales
  for (const [clave, nombre] of [
    ['min', 'cota base'],
    ['max', 'cota máxima'],
  ]) {
    const oficial = est.altitud?.[clave];
    if (oficial == null) continue;
    const dif = analitica.cotas[clave] - oficial;
    avisa(
      estacion,
      `${nombre} a ±${COTA_M} m`,
      Math.abs(dif) <= COTA_M,
      `medida ${analitica.cotas[clave]} m, oficial ${oficial} m`,
    );
  }

  // 3. Remontes: desnivel y longitud declarados en OSM frente a los medidos
  const medidas = new Map(analitica.remontes.map((m) => [m.id, m]));
  const comparados = [];
  for (const r of datos.remontes) {
    const m = medidas.get(r.id);
    if (!m) continue;
    if (r.dif) comparados.push({ n: r.n, que: 'desnivel', osm: r.dif, nuestro: m.desnivel });
    if (r.lon) comparados.push({ n: r.n, que: 'longitud', osm: r.lon, nuestro: m.longitud });
  }
  if (comparados.length) {
    const fuera = comparados.filter((c) => Math.abs(c.nuestro - c.osm) / c.osm > REMONTE_PROPORCION_MAX);
    avisa(
      estacion,
      'remontes frente a OSM a ±10 %',
      1 - fuera.length / comparados.length >= REMONTE_ACIERTOS,
      `${comparados.length - fuera.length} de ${comparados.length}` +
        (fuera.length
          ? `; fuera: ${fuera.map((c) => `${c.n || 'sin nombre'} (${c.que} ${c.nuestro} m, OSM ${c.osm} m)`).join(', ')}`
          : ''),
    );
  }

  // 4. Holgura del cable sobre la malla que se dibuja, vano a vano
  let peor = { holgura: Infinity };
  for (const e of manifiesto.escenas) {
    const malla = leerRejilla(rutaMalla(e.id));
    const v = leerJSON(ruta('public', e.archivos.vectores));
    for (const r of v.remontes) {
      if (!r.torres) continue;
      for (let i = 1; i < r.torres.length; i++) {
        const [ax, ay, az, ah] = r.torres[i - 1],
          [bx, by, bz, bh] = r.torres[i];
        const luz = Math.hypot(bx - ax, by - ay);
        for (let t = 0.02; t < 0.99; t += Math.min(0.05, 3 / luz)) {
          const cable = az + ah + (bz + bh - az - ah) * t - 4 * FLECHA * luz * t * (1 - t);
          const holgura = cable - altura(malla, ax + (bx - ax) * t, ay + (by - ay) * t);
          if (holgura < peor.holgura) peor = { holgura, n: r.n || r.t };
        }
      }
    }
  }
  if (peor.holgura < Infinity)
    avisa(
      estacion,
      `holgura del cable ≥ ${HOLGURA_MIN} m`,
      peor.holgura >= HOLGURA_MIN,
      `mínima ${peor.holgura.toFixed(1)} m (${peor.n})`,
    );

  // 5. Pistas cuesta abajo
  const bajadas = analitica.pistas.filter((p) => p.desnivel != null);
  const malas = bajadas.filter((p) => p.desnivel < 0 || p.salida < p.llegada || (p.longitud > 100 && p.desnivel === 0));
  avisa(
    estacion,
    'pistas con desnivel positivo',
    !malas.length,
    `${bajadas.length - malas.length} de ${bajadas.length}${malas.length ? `; ${malas.map((p) => p.n || p.ids[0]).join(', ')}` : ''}`,
  );

  // 6. Peso de la carga inicial (relieve, lámina pequeña, vectores y árboles; la lámina grande llega después)
  for (const e of manifiesto.escenas) {
    const kb = (e.bytes.relieve + e.bytes.laminaPequena + e.bytes.vectores * 0.3 + e.bytes.arboles) / 1024;
    avisa(
      estacion,
      `${e.id}: carga inicial ≤ ${INICIAL_KB} KB`,
      kb <= INICIAL_KB,
      `${Math.round(kb)} KB (vectores con gzip estimado)`,
    );
  }
}

console.table(filas);
if (fallos) {
  console.error(`${fallos} comprobaciones no se cumplen`);
  process.exit(1);
}
console.log('Todo en orden');
