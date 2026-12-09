// Relieve de cada escena: MDT05 del IGN (5 m) y, fuera de España (Francia, Andorra), Terrain Tiles de AWS (Terrarium).
// Deja en la caché dos rejillas por escena: la de detalle (4 por celda, para pintar la lámina y medir pistas) y
// la de la malla 3D (data/escenas.json fija su tamaño).
// Uso: node tools/3d/relieve.mjs [estación o escena…]   (sin argumentos, todas; «pilotos» para los tres pilotos)
import fs from 'node:fs';
import path from 'node:path';
import { fromArrayBuffer } from 'geotiff';
import sharp from 'sharp';
import { proyeccion } from '../lib/geo.mjs';
import { argumentos, CACHE, escenas, guardarRejilla, rutaDetalle, rutaMalla } from './comun.mjs';
import { distancia, gauss, mediana, pendiente } from './rejilla.mjs';

// Bloques del IGN: 400 × 540 píxeles de 0,000045° (unos 2 × 2 km), con 3 píxeles de solape para interpolar.
// Se alinean con el origen de la cobertura y se piden con tamaño explícito (SCALESIZE) e interpolación bilineal:
// sin eso el servidor devuelve un píxel de menos o repite columnas, y el sombreado muestra líneas rectas.
const PX = 0.000045;
const ORIGEN_LAT = 43.929977;
const ORIGEN_LNG = -18.209977;
const FILAS = 400;
const COLUMNAS = 540;
const SOLAPE = 3;
const WCS = 'https://servicios.idee.es/wcs-inspire/mdt';
const Z_TERRARIUM = 13;
/** Franja (m) en la que se mide el desfase entre los dos relieves y se funden. */
const FRANJA_DESFASE = 500;
const FRANJA_FUNDIDO = 150;

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function descargar(url, intentos = 5) {
  for (let i = 0; i < intentos; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'estaciones-esqui/0.1' } });
      const tipo = r.headers.get('content-type') || '';
      const cuerpo = Buffer.from(await r.arrayBuffer());
      if (r.ok && !tipo.includes('xml')) return cuerpo;
      if (r.ok || r.status === 404) return { error: `${r.status} ${cuerpo.toString().slice(0, 200)}` };
    } catch (e) {
      if (i === intentos - 1) throw e;
    }
    await espera(2000 * 2 ** i);
  }
  throw new Error(`No se pudo descargar ${url}`);
}

// ——— IGN ———
const bloques = new Map();
const claveBloque = (i, j) => `${i}_${j}`;
const bloqueDe = (lat, lng) => [
  Math.floor((ORIGEN_LAT - lat) / (FILAS * PX)),
  Math.floor((lng - ORIGEN_LNG) / (COLUMNAS * PX)),
];
async function cargarBloqueIGN(i, j) {
  const clave = claveBloque(i, j);
  if (bloques.has(clave)) return;
  const archivo = path.join(CACHE, 'ign5', `f${i}_c${j}.tif`);
  const vacio = archivo.replace(/\.tif$/, '.vacio');
  if (fs.existsSync(vacio)) return bloques.set(clave, null);
  if (!fs.existsSync(archivo)) {
    const n = ORIGEN_LAT - (i * FILAS - SOLAPE) * PX,
      s = ORIGEN_LAT - ((i + 1) * FILAS + SOLAPE) * PX;
    const w = ORIGEN_LNG + (j * COLUMNAS - SOLAPE) * PX,
      e = ORIGEN_LNG + ((j + 1) * COLUMNAS + SOLAPE) * PX;
    const url =
      `${WCS}?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&CoverageId=Elevacion4258_5&FORMAT=image/tiff` +
      `&SUBSET=Lat(${s.toFixed(8)},${n.toFixed(8)})&SUBSET=Long(${w.toFixed(8)},${e.toFixed(8)})` +
      `&SCALESIZE=Long(${COLUMNAS + 2 * SOLAPE}),Lat(${FILAS + 2 * SOLAPE})&INTERPOLATION=bilinear`;
    const r = await descargar(url);
    fs.mkdirSync(path.dirname(archivo), { recursive: true });
    if (!Buffer.isBuffer(r)) {
      // Bloque entero fuera de la cobertura del IGN
      fs.writeFileSync(vacio, r.error);
      return bloques.set(clave, null);
    }
    fs.writeFileSync(archivo, r);
  }
  const b = fs.readFileSync(archivo);
  const tiff = await fromArrayBuffer(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  const im = await tiff.getImage();
  const [w, s, e, n] = im.getBoundingBox();
  const [datos] = await im.readRasters();
  const W = im.getWidth(),
    H = im.getHeight();
  bloques.set(clave, { w, n, dx: (e - w) / W, dy: (n - s) / H, W, H, datos });
}
/** Altura del IGN en (lat, lng), o NaN si alguno de los cuatro píxeles vecinos está fuera de España. */
function alturaIGN(lat, lng) {
  const b = bloques.get(claveBloque(...bloqueDe(lat, lng)));
  if (!b) return NaN;
  const fx = (lng - b.w) / b.dx - 0.5,
    fy = (b.n - lat) / b.dy - 0.5;
  const i = Math.min(Math.max(Math.floor(fx), 0), b.W - 2),
    j = Math.min(Math.max(Math.floor(fy), 0), b.H - 2);
  const tx = fx - i,
    ty = fy - j;
  const k = j * b.W + i;
  const a = b.datos[k],
    c = b.datos[k + 1],
    d = b.datos[k + b.W],
    f = b.datos[k + b.W + 1];
  if (a <= 0 || c <= 0 || d <= 0 || f <= 0) return NaN;
  return (a * (1 - tx) + c * tx) * (1 - ty) + (d * (1 - tx) + f * tx) * ty;
}

// ——— Terrarium (Web Mercator, z13) ———
const teselas = new Map();
const N = 2 ** Z_TERRARIUM * 256;
const pixelMercator = (lat, lng) => [
  ((lng + 180) / 360) * N,
  ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * N,
];
async function cargarTesela(x, y) {
  const clave = `${x}/${y}`;
  if (teselas.has(clave)) return;
  const archivo = path.join(CACHE, 'terrarium', String(Z_TERRARIUM), String(x), `${y}.png`);
  if (!fs.existsSync(archivo)) {
    const r = await descargar(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z_TERRARIUM}/${x}/${y}.png`);
    if (!Buffer.isBuffer(r)) throw new Error(`Terrarium ${clave}: ${r.error}`);
    fs.mkdirSync(path.dirname(archivo), { recursive: true });
    fs.writeFileSync(archivo, r);
  }
  const { data, info } = await sharp(archivo).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const alt = new Float32Array(256 * 256);
  for (let k = 0; k < alt.length; k++)
    alt[k] = data[k * info.channels] * 256 + data[k * info.channels + 1] + data[k * info.channels + 2] / 256 - 32768;
  teselas.set(clave, alt);
}
function pixelTerrarium(px, py) {
  const t = teselas.get(`${Math.floor(px / 256)}/${Math.floor(py / 256)}`);
  if (!t) throw new Error(`Falta la tesela de Terrarium de ${px}, ${py}`);
  return t[(py % 256) * 256 + (px % 256)];
}
function alturaTerrarium(lat, lng) {
  const [px, py] = pixelMercator(lat, lng);
  const fx = px - 0.5,
    fy = py - 0.5;
  const i = Math.floor(fx),
    j = Math.floor(fy);
  const tx = fx - i,
    ty = fy - j;
  return (
    (pixelTerrarium(i, j) * (1 - tx) + pixelTerrarium(i + 1, j) * tx) * (1 - ty) +
    (pixelTerrarium(i, j + 1) * (1 - tx) + pixelTerrarium(i + 1, j + 1) * tx) * ty
  );
}

async function relieve(esc) {
  const t0 = Date.now();
  const pr = proyeccion(esc.origen);
  // Rejilla de detalle: 4 nodos por celda de la malla, en los centros de los píxeles de la lámina
  const texel = esc.celda / 4;
  const nx = (esc.nx - 1) * 4,
    ny = (esc.ny - 1) * 4;
  const x0 = esc.x0 + texel / 2,
    y0 = esc.y0 + texel / 2;

  // Bloques del IGN que cubren el recuadro (con un poco de margen para el supermuestreo)
  const [s, w, n, e] = esc.bbox;
  const pad = 0.001;
  const pendientes = [];
  const [i0, j0] = bloqueDe(n + pad, w - pad),
    [i1, j1] = bloqueDe(s - pad, e + pad);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) pendientes.push([i, j]);
  for (let k = 0; k < pendientes.length; k += 4)
    await Promise.all(pendientes.slice(k, k + 4).map(([i, j]) => cargarBloqueIGN(i, j)));

  // Muestreo del IGN; si el nodo es más ancho que el píxel del IGN se promedian sub-muestras
  const sub = Math.ceil(texel / 5);
  const ign = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      let suma = 0,
        cuenta = 0;
      for (let b = 0; b < sub; b++)
        for (let a = 0; a < sub; a++) {
          const x = x0 + (i + (a + 0.5) / sub - 0.5) * texel,
            y = y0 + (j + (b + 0.5) / sub - 0.5) * texel;
          const [lat, lng] = pr.aLatLng([x, y]);
          const h = alturaIGN(lat, lng);
          if (Number.isNaN(h)) {
            cuenta = -1;
            break;
          }
          suma += h;
          cuenta++;
        }
      ign[j * nx + i] = cuenta > 0 ? suma / cuenta : NaN;
    }

  // Huecos del IGN (fuera de España): Terrarium con el desfase medido en la franja de contacto, fundido en 150 m
  const hueco = new Uint8Array(nx * ny);
  let nHuecos = 0;
  for (let k = 0; k < ign.length; k++)
    if (Number.isNaN(ign[k])) {
      hueco[k] = 1;
      nHuecos++;
    }
  let desfase = 0;
  const datos = new Float32Array(nx * ny);
  if (nHuecos) {
    const d = distancia(hueco, nx, ny);
    const franja = FRANJA_DESFASE / texel;
    const teselasNecesarias = new Set();
    for (let j = 0; j < ny; j += 2)
      for (let i = 0; i < nx; i += 2)
        if (d[j * nx + i] <= franja + 2) {
          const [px, py] = pixelMercator(...pr.aLatLng([x0 + i * texel, y0 + j * texel]));
          for (const [ox, oy] of [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ])
            teselasNecesarias.add(`${Math.floor((px + ox) / 256)}/${Math.floor((py + oy) / 256)}`);
        }
    const lista = [...teselasNecesarias].map((c) => c.split('/').map(Number));
    for (let k = 0; k < lista.length; k += 6)
      await Promise.all(lista.slice(k, k + 6).map(([x, y]) => cargarTesela(x, y)));
    const terr = new Float32Array(nx * ny).fill(NaN);
    const diferencias = [];
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        if (d[k] > franja) continue;
        terr[k] = alturaTerrarium(...pr.aLatLng([x0 + i * texel, y0 + j * texel]));
        if (!hueco[k] && i % 3 === 0 && j % 3 === 0) diferencias.push(ign[k] - terr[k]);
      }
    desfase = diferencias.length > 50 ? mediana(diferencias) : 0;
    // Terrarium tiene píxeles de unos 14 m: interpolado a la escala de la lámina, el sombreado sale cuadriculado.
    // Se suaviza a su escala (fuera de la franja se rellena con el IGN, que no se llega a usar)
    for (let k = 0; k < terr.length; k++) if (Number.isNaN(terr[k])) terr[k] = ign[k];
    const terrSuave = gauss(terr, nx, ny, 12 / texel);
    const fundido = FRANJA_FUNDIDO / texel;
    for (let k = 0; k < datos.length; k++) {
      if (d[k] >= fundido) datos[k] = ign[k];
      else {
        const p = d[k] / fundido;
        datos[k] = (terrSuave[k] + desfase) * (1 - p) + (hueco[k] ? 0 : ign[k] * p);
      }
    }
  } else datos.set(ign);

  // El IGN da metros enteros: se suaviza más en lo llano (donde los escalones de 1 m se verían en el sombreado)
  const fino = gauss(datos, nx, ny, 4 / texel);
  const grueso = gauss(datos, nx, ny, 14 / texel);
  // Pendiente del relieve fino promediada: en una cresta o un fondo de valle la del grueso sería casi nula y la
  // mezcla hundiría la cresta (en el sombreado, una línea oscura y otra clara a lo largo)
  const p = gauss(pendiente(fino, nx, ny, texel), nx, ny, 14 / texel);
  const detalle = new Float32Array(nx * ny);
  for (let k = 0; k < detalle.length; k++) {
    const peso = Math.min(Math.max((p[k] - 0.04) / 0.16, 0), 1);
    detalle[k] = fino[k] * peso + grueso[k] * (1 - peso);
  }

  // Malla: media de los 4 × 4 nodos de detalle alrededor de cada vértice
  const malla = new Float32Array(esc.nx * esc.ny);
  for (let J = 0; J < esc.ny; J++)
    for (let I = 0; I < esc.nx; I++) {
      let suma = 0;
      for (let b = -2; b < 2; b++)
        for (let a = -2; a < 2; a++) {
          const i = Math.min(Math.max(4 * I + a, 0), nx - 1),
            j = Math.min(Math.max(4 * J + b, 0), ny - 1);
          suma += detalle[j * nx + i];
        }
      malla[J * esc.nx + I] = suma / 16;
    }

  let min = Infinity,
    max = -Infinity;
  for (const v of malla) {
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
  const meta = { escena: esc.id, terrarium: +(nHuecos / (nx * ny)).toFixed(4), desfase: +desfase.toFixed(1) };
  guardarRejilla(rutaDetalle(esc.id), { ...meta, x0, y0, celda: texel, nx, ny, datos: detalle });
  guardarRejilla(rutaMalla(esc.id), {
    ...meta,
    x0: esc.x0,
    y0: esc.y0,
    celda: esc.celda,
    nx: esc.nx,
    ny: esc.ny,
    datos: malla,
  });
  return {
    escena: esc.id,
    bloques: pendientes.length,
    cotas: `${Math.round(min)}–${Math.round(max)} m`,
    terrarium: `${(meta.terrarium * 100).toFixed(1)} %`,
    desfase: nHuecos ? `${meta.desfase} m` : '–',
    segundos: ((Date.now() - t0) / 1000).toFixed(1),
  };
}

const resumen = [];
for (const esc of escenas(argumentos())) {
  console.log(`Relieve de ${esc.id}…`);
  resumen.push(await relieve(esc));
  // Libera los bloques de la escena anterior
  bloques.clear();
  teselas.clear();
}
console.table(resumen);
