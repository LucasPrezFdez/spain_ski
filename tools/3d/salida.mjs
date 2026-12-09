// Recursos del visor 3D de cada estación, con nombres con hash para cachearlos para siempre:
//   public/3d/<estación>.json                  manifiesto (escenas, rejilla, luz y archivos)
//   public/3d/<estación>/<escena>-relieve.<h>.bin   alturas en decímetros (Uint16) con predictor y zlib
//   public/3d/<estación>/<escena>-lamina-{grande,pequena}.<h>.webp
//   public/3d/<estación>/<escena>-vectores.<h>.json  pistas, remontes con sus torres, cumbres, refugios y edificios
//   public/3d/<estación>/<escena>-arboles.<h>.bin    árboles (x, y, especie, escala) con zlib
// Uso: node tools/3d/salida.mjs [estación…]   (después de relieve, entorno, analítica y lámina)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { proyeccion } from '../lib/geo.mjs';
import {
  altura,
  argumentos,
  escenas,
  escribirJSON,
  leerJSON,
  leerRejilla,
  pistasDe,
  ruta,
  rutaArboles,
  rutaDetalle,
  rutaLamina,
  rutaMalla,
} from './comun.mjs';

export const ATRIBUCION =
  'Relieve: MDT05 © IGN (CC BY 4.0) y Terrain Tiles · Pistas, remontes y bosques © colaboradores de OpenStreetMap (ODbL)';

/** Remontes: altura de las torres y de las estaciones, holgura mínima del cable sobre el suelo y flecha. */
const REMONTE = {
  aereo: { torre: 9, estacion: 6, holgura: 6 },
  cabina: { torre: 14, estacion: 8, holgura: 8 },
  arrastre: { torre: 6, estacion: 4, holgura: 3.5 },
};
const CLASE_REMONTE = {
  chair_lift: 'aereo',
  mixed_lift: 'aereo',
  gondola: 'cabina',
  cable_car: 'cabina',
  drag_lift: 'arrastre',
  't-bar': 'arrastre',
  'j-bar': 'arrastre',
  platter: 'arrastre',
};
/** Cintas y cuerdas van a ras de suelo, sin torres. */
const A_RAS = new Set(['magic_carpet', 'rope_tow']);
const FLECHA = 0.02; // de la luz entre torres
const VANO_MAX = 160;
const TORRE_MAX = 40;

const hash = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 10);
const d1 = (v) => Math.round(v * 10) / 10;

/** Relieve: decímetros en Uint16, predictor de gradiente (izquierda + abajo − diagonal) y bytes por planos. */
export function codificarRelieve(r) {
  const { nx, ny } = r;
  const dm = new Uint16Array(nx * ny);
  for (let k = 0; k < dm.length; k++) dm[k] = Math.min(65535, Math.max(0, Math.round(r.datos[k] * 10)));
  const res = new Uint16Array(nx * ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      const a = i ? dm[k - 1] : 0,
        b = j ? dm[k - nx] : 0,
        c = i && j ? dm[k - nx - 1] : 0;
      const pred = i && j ? a + b - c : i ? a : b;
      res[k] = (dm[k] - pred) & 0xffff;
    }
  const planos = Buffer.alloc(nx * ny * 2);
  for (let k = 0; k < res.length; k++) {
    planos[k] = res[k] & 0xff;
    planos[k + res.length] = res[k] >> 8;
  }
  return zlib.deflateSync(planos, { level: 9 });
}

/** Distancia del punto p a la polilínea: [distancia, recorrido a lo largo de la línea hasta la proyección]. */
function proyectar(p, linea) {
  let mejor = [Infinity, 0],
    acum = 0;
  for (let i = 1; i < linea.length; i++) {
    const [ax, ay] = linea[i - 1],
      [bx, by] = linea[i];
    const dx = bx - ax,
      dy = by - ay,
      l2 = dx * dx + dy * dy,
      l = Math.sqrt(l2);
    const t = l2 ? Math.min(1, Math.max(0, ((p[0] - ax) * dx + (p[1] - ay) * dy) / l2)) : 0;
    const d = Math.hypot(p[0] - ax - t * dx, p[1] - ay - t * dy);
    if (d < mejor[0]) mejor = [d, acum + t * l];
    acum += l;
  }
  return mejor;
}
/** Punto a una distancia s a lo largo de la polilínea. */
function enRecorrido(linea, s) {
  for (let i = 1; i < linea.length; i++) {
    const [ax, ay] = linea[i - 1],
      [bx, by] = linea[i];
    const l = Math.hypot(bx - ax, by - ay);
    if (s <= l || i === linea.length - 1) {
      const t = l ? Math.min(s / l, 1) : 0;
      return [ax + (bx - ax) * t, ay + (by - ay) * t];
    }
    s -= l;
  }
  return linea.at(-1);
}

/**
 * Torres de un remonte: las de OSM que caen sobre la línea o, si no hay, repartidas en vanos de hasta 160 m. Después
 * se suben las torres (o se añade una intermedia) hasta que el cable, con su flecha, libra el suelo con la holgura
 * pedida. Devuelve los apoyos de extremo a extremo: [x, y, z del suelo, altura del cable sobre el suelo].
 */
export function torres(linea, tipo, pilonasXY, malla) {
  const clase = REMONTE[CLASE_REMONTE[tipo] ?? 'aereo'];
  const largo = linea.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - linea[i - 1][0], p[1] - linea[i - 1][1]) : 0), 0);
  let apoyos = pilonasXY
    .map((p) => proyectar(p, linea))
    .filter(([d, s]) => d < 15 && s > 10 && s < largo - 10)
    .map(([, s]) => s)
    .sort((a, b) => a - b)
    .filter((s, i, a) => !i || s - a[i - 1] > 15);
  if (apoyos.length < 2) {
    const vanos = Math.max(1, Math.ceil(largo / VANO_MAX));
    apoyos = Array.from({ length: vanos - 1 }, (_, i) => ((i + 1) * largo) / vanos);
  }
  // Recorrido, altura sobre el suelo y si es estación (los extremos no se suben)
  let puntos = [
    { s: 0, alto: clase.estacion, fijo: true },
    ...apoyos.map((s) => ({ s, alto: clase.torre, fijo: false })),
    { s: largo, alto: clase.estacion, fijo: true },
  ];
  const suelo = (s) => altura(malla, ...enRecorrido(linea, s));
  for (let vuelta = 0; vuelta < 60; vuelta++) {
    let peor = null;
    for (let i = 1; i < puntos.length; i++) {
      const a = puntos[i - 1],
        b = puntos[i];
      const za = suelo(a.s) + a.alto,
        zb = suelo(b.s) + b.alto;
      const luz = b.s - a.s,
        flecha = FLECHA * luz;
      for (let s = a.s + 1; s < b.s - 0.5; s += 2) {
        const t = (s - a.s) / luz;
        const cable = za + (zb - za) * t - 4 * flecha * t * (1 - t);
        const falta = clase.holgura - (cable - suelo(s));
        if (falta > 0.05 && (!peor || falta > peor.falta)) peor = { i, s, falta, luz };
      }
    }
    if (!peor) break;
    const a = puntos[peor.i - 1],
      b = puntos[peor.i];
    if (peor.luz > 80 && peor.s - a.s > 30 && b.s - peor.s > 30)
      puntos = [...puntos.slice(0, peor.i), { s: peor.s, alto: clase.torre, fijo: false }, ...puntos.slice(peor.i)];
    else {
      let subio = false;
      for (const p of [a, b])
        if (!p.fijo && p.alto < TORRE_MAX) {
          p.alto = Math.min(TORRE_MAX, p.alto + peor.falta + 0.5);
          subio = true;
        }
      if (subio) continue;
      // Vano entre dos estaciones con el punto bajo cerca de una de ellas: torre en el centro del vano
      if (peor.luz < 40) break; // demasiado corto: se queda así y lo señala check.mjs
      const centro = (a.s + b.s) / 2;
      puntos = [...puntos.slice(0, peor.i), { s: centro, alto: clase.torre, fijo: false }, ...puntos.slice(peor.i)];
    }
  }
  return puntos.map((p) => {
    const [x, y] = enRecorrido(linea, p.s);
    return [d1(x), d1(y), d1(altura(malla, x, y)), d1(p.alto)];
  });
}

function salida(estacion, suyas) {
  const dir = ruta('public', '3d', estacion);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const escribir = (nombre, ext, buf) => {
    const archivo = `${nombre}.${hash(buf)}.${ext}`;
    fs.writeFileSync(path.join(dir, archivo), buf);
    return { archivo: `/3d/${estacion}/${archivo}`, bytes: buf.length };
  };
  const datos = pistasDe(estacion);
  const analitica = leerJSON(ruta('data', 'analitica', `${estacion}.json`));
  const grupoDe = new Map();
  analitica.pistas.forEach((g, i) => g.ids.forEach((id) => grupoDe.set(id, i)));
  const medidasRemonte = new Map(analitica.remontes.map((m) => [m.id, m]));

  const manifiesto = { version: 1, estacion, atribucion: ATRIBUCION, escenas: [] };
  for (const esc of suyas) {
    const malla = leerRejilla(rutaMalla(esc.id));
    const pr = proyeccion(esc.origen);
    const xy = (latlng) => pr.aXY(latlng).map(d1);
    const plano = (pts) => pts.flatMap(xy);
    const ent = leerJSON(ruta('research', 'osm', 'entorno', `${esc.id}.json`));
    const pilonas = ent.pilonas.map((p) => pr.aXY(p.p));
    const enEscena = new Set([...esc.pistas, ...esc.remontes]);

    // Grupos de pistas de esta escena (para la ficha al pulsar una pista)
    const gruposUsados = [...new Set(esc.pistas.map((id) => grupoDe.get(id)).filter((g) => g != null))];
    const indice = new Map(gruposUsados.map((g, i) => [g, i]));
    const grupos = gruposUsados.map((g) => {
      const { ids: _ids, ...resto } = analitica.pistas[g];
      return resto;
    });
    const pistas = datos.pistas
      .filter((p) => enEscena.has(p.id))
      .map((p) => ({ id: p.id, n: p.n, d: p.d, a: p.a || undefined, g: indice.get(grupoDe.get(p.id)), c: plano(p.c) }));
    const remontes = datos.remontes
      .filter((r) => enEscena.has(r.id))
      .map((r) => {
        const linea = r.c.map((p) => pr.aXY(p));
        const m = medidasRemonte.get(r.id);
        return {
          id: r.id,
          n: r.n,
          t: r.t,
          c: plano(r.c),
          torres: A_RAS.has(r.t) ? undefined : torres(linea, r.t, pilonas, malla),
          cap: r.cap,
          pl: r.pl,
          desnivel: m?.desnivel,
          longitud: m?.longitud,
          inclinacion: m?.inclinacion,
          velocidad: m?.velocidad,
        };
      });
    // Cumbres con nombre: la cota de OSM y la nuestra (el punto más alto a menos de 40 m)
    const cotaLocal = (x, y) => {
      let max = -Infinity;
      for (let dy = -40; dy <= 40; dy += 10)
        for (let dx = -40; dx <= 40; dx += 10)
          if (dx * dx + dy * dy <= 1600) max = Math.max(max, altura(malla, x + dx, y + dy));
      return max;
    };
    const dentro = ([x, y]) =>
      x >= esc.x0 && y >= esc.y0 && x <= esc.x0 + (esc.nx - 1) * esc.celda && y <= esc.y0 + (esc.ny - 1) * esc.celda;
    const puntos = (lista) => lista.filter((c) => c.nombre && dentro(pr.aXY(c.p)));
    const vectores = {
      grupos,
      pistas,
      remontes,
      cumbres: puntos(ent.cumbres).map((c) => {
        const [x, y] = xy(c.p);
        return { n: c.nombre, ele: c.ele, p: [x, y], z: Math.round(cotaLocal(x, y)) };
      }),
      collados: puntos(ent.collados).map((c) => ({ n: c.nombre, ele: c.ele, p: xy(c.p) })),
      refugios: puntos(ent.refugios).map((c) => ({ n: c.nombre, p: xy(c.p) })),
      pueblos: puntos(ent.pueblos).map((c) => ({ n: c.nombre, t: c.tipo, p: xy(c.p) })),
      edificios: ent.edificios
        .filter((e) => e.exterior[0].length >= 4)
        .map((e) => ({ c: plano(e.exterior[0].slice(0, -1)), h: e.alto ? d1(e.alto) : undefined }))
        .filter((e) => dentro(e.c.slice(0, 2))),
    };

    // Árboles: x e y en 1/65535 del ancho y alto de la escena, especie (0 conífera, 1 frondosa) y escala (0,5–1,5)
    const { arboles } = leerJSON(rutaArboles(esc.id));
    const ancho = (esc.nx - 1) * esc.celda,
      alto = (esc.ny - 1) * esc.celda;
    const bin = Buffer.alloc(arboles.length * 6);
    arboles.forEach(([x, y, especie, escala], i) => {
      bin.writeUInt16LE(Math.round(((x - esc.x0) / ancho) * 65535), i * 6);
      bin.writeUInt16LE(Math.round(((y - esc.y0) / alto) * 65535), i * 6 + 2);
      bin[i * 6 + 4] = especie;
      bin[i * 6 + 5] = Math.round(Math.min(Math.max(escala - 0.5, 0), 1) * 255);
    });

    let min = Infinity,
      max = -Infinity;
    for (const v of malla.datos) {
      min = Math.min(min, v);
      max = Math.max(max, v);
    }
    const detalle = leerRejilla(rutaDetalle(esc.id));
    const archivos = {
      relieve: escribir(`${esc.id}-relieve`, 'bin', codificarRelieve(malla)),
      laminaPequena: escribir(`${esc.id}-lamina-pequena`, 'webp', fs.readFileSync(rutaLamina(esc.id, 'pequena'))),
      laminaGrande: escribir(`${esc.id}-lamina-grande`, 'webp', fs.readFileSync(rutaLamina(esc.id, 'grande'))),
      vectores: escribir(`${esc.id}-vectores`, 'json', Buffer.from(JSON.stringify(vectores))),
      arboles: escribir(`${esc.id}-arboles`, 'bin', zlib.deflateSync(bin, { level: 9 })),
    };
    manifiesto.escenas.push({
      id: esc.id,
      nombre: esc.nombre,
      origen: esc.origen,
      x0: esc.x0,
      y0: esc.y0,
      celda: esc.celda,
      nx: esc.nx,
      ny: esc.ny,
      cotas: { min: Math.floor(min), max: Math.ceil(max) },
      lamina: { ancho: detalle.nx, alto: detalle.ny },
      // Hacia dónde mira la cámara al empezar (ladera arriba) y de dónde viene la luz horneada en la lámina
      vista: analitica.orientacion ? (analitica.orientacion.grados + 180) % 360 : null,
      arboles: arboles.length,
      archivos: Object.fromEntries(Object.entries(archivos).map(([k, v]) => [k, v.archivo])),
      bytes: Object.fromEntries(Object.entries(archivos).map(([k, v]) => [k, v.bytes])),
    });
  }
  escribirJSON(ruta('public', '3d', `${estacion}.json`), manifiesto, 1);
  return manifiesto;
}

const elegidas = escenas(argumentos());
const resumen = [];
for (const [estacion, suyas] of Map.groupBy(elegidas, (e) => e.estacion)) {
  const m = salida(estacion, suyas);
  for (const e of m.escenas) {
    const kb = (k) => Math.round(e.bytes[k] / 1024);
    const gz = Math.round(zlib.gzipSync(fs.readFileSync(ruta('public', e.archivos.vectores))).length / 1024);
    resumen.push({
      escena: e.id,
      relieve: kb('relieve'),
      'lámina pequeña': kb('laminaPequena'),
      'lámina grande': kb('laminaGrande'),
      'vectores (gz)': gz,
      arboles: kb('arboles'),
      'inicial (KB)': kb('relieve') + kb('laminaPequena') + gz + kb('arboles'),
    });
  }
}
console.table(resumen);
