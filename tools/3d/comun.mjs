// Rutas y utilidades compartidas por los pasos de tools/3d
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const ruta = (...partes) => path.join(RAIZ, ...partes);

/** Caché local, fuera de git: relieve descargado y rejillas intermedias. */
export const CACHE = ruta('research', 'dem');

export const leerJSON = (archivo) => JSON.parse(fs.readFileSync(archivo, 'utf8'));
export function escribirJSON(archivo, datos, sangria = 0) {
  fs.mkdirSync(path.dirname(archivo), { recursive: true });
  fs.writeFileSync(archivo, JSON.stringify(datos, null, sangria) + '\n');
}

export const estaciones = () => leerJSON(ruta('data', 'estaciones.json'));
export const pistasDe = (id) => leerJSON(ruta('data', 'pistas', `${id}.json`));

/** Escenas de data/escenas.json; con `ids` (de estación o de escena) se queda con esas. */
export function escenas(ids = []) {
  const todas = leerJSON(ruta('data', 'escenas.json'));
  if (!ids.length) return todas;
  const elegidas = todas.filter((e) => ids.includes(e.estacion) || ids.includes(e.id));
  const sobran = ids.filter((id) => !todas.some((e) => e.estacion === id || e.id === id));
  if (sobran.length) throw new Error(`Sin escena: ${sobran.join(', ')}`);
  return elegidas;
}

/** Los tres pilotos de la fase 4: la más grande y con frontera, la de más roca y la nórdica de gama baja. */
export const PILOTOS = ['formigal-panticosa', 'sierra-nevada', 'navafria'];

/** Identificadores de la línea de órdenes; «pilotos» equivale a los tres pilotos. */
export const argumentos = () => process.argv.slice(2).flatMap((a) => (a === 'pilotos' ? PILOTOS : [a]));

// Rejillas de relieve guardadas en la caché: cabecera JSON en una línea y después Float32 en metros
export function guardarRejilla(archivo, rejilla) {
  const { datos, ...cabecera } = rejilla;
  fs.mkdirSync(path.dirname(archivo), { recursive: true });
  const linea = Buffer.from(JSON.stringify(cabecera) + '\n');
  fs.writeFileSync(archivo, Buffer.concat([linea, Buffer.from(datos.buffer, datos.byteOffset, datos.byteLength)]));
}
export function leerRejilla(archivo) {
  const b = fs.readFileSync(archivo);
  const fin = b.indexOf(10);
  const cabecera = JSON.parse(b.subarray(0, fin).toString());
  const cuerpo = b.subarray(fin + 1);
  const datos = new Float32Array(cuerpo.buffer.slice(cuerpo.byteOffset, cuerpo.byteOffset + cuerpo.byteLength));
  return { ...cabecera, datos };
}

/**
 * Altura en (x, y) metros locales por interpolación bilineal. La rejilla tiene `nx`×`ny` nodos separados `celda`
 * metros; el nodo (0, 0) está en la esquina suroeste (x0, y0) y las filas van de sur a norte.
 */
export function altura(r, x, y) {
  const fx = Math.min(Math.max((x - r.x0) / r.celda, 0), r.nx - 1.000001);
  const fy = Math.min(Math.max((y - r.y0) / r.celda, 0), r.ny - 1.000001);
  const i = Math.floor(fx),
    j = Math.floor(fy);
  const tx = fx - i,
    ty = fy - j;
  const k = j * r.nx + i,
    d = r.datos;
  return (d[k] * (1 - tx) + d[k + 1] * tx) * (1 - ty) + (d[k + r.nx] * (1 - tx) + d[k + r.nx + 1] * tx) * ty;
}

export const rutaMalla = (escena) => path.join(CACHE, 'rejillas', `${escena}.malla.f32`);
export const rutaDetalle = (escena) => path.join(CACHE, 'rejillas', `${escena}.detalle.f32`);
export const rutaLamina = (escena, lado) => path.join(CACHE, 'laminas', `${escena}-${lado}.webp`);
export const rutaArboles = (escena) => path.join(CACHE, 'laminas', `${escena}.arboles.json`);
