// Descarga de los recursos de una escena. La lámina grande se pide aparte, al acercarse.
import { decodificarArboles, decodificarRelieve, type Arbol } from '../lib/relieve.ts';
import type { EscenaManifiesto, Manifiesto, Relieve, Vectores } from './tipos.ts';

export interface DatosEscena {
  relieve: Relieve;
  lamina: ImageBitmap;
  vectores: Vectores;
  arboles: Arbol[];
}

async function pedir(url: string, senal?: AbortSignal): Promise<Response> {
  const r = await fetch(url, { signal: senal });
  if (!r.ok) throw new Error(`${r.status} al pedir ${url}`);
  return r;
}

export async function cargarManifiesto(url: string, senal?: AbortSignal): Promise<Manifiesto> {
  return (await pedir(url, senal)).json() as Promise<Manifiesto>;
}

/** Imagen lista para subir a la GPU, ya volteada (las texturas de three.js tienen el origen abajo). */
export async function cargarImagen(url: string, senal?: AbortSignal): Promise<ImageBitmap> {
  const blob = await (await pedir(url, senal)).blob();
  return createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}

export async function cargarEscena(esc: EscenaManifiesto, senal?: AbortSignal): Promise<DatosEscena> {
  const a = esc.archivos;
  const [relieve, lamina, vectores, arboles] = await Promise.all([
    pedir(a.relieve, senal)
      .then((r) => r.arrayBuffer())
      .then((b) => decodificarRelieve(b, esc.nx, esc.ny))
      .then((datos): Relieve => ({ x0: esc.x0, y0: esc.y0, celda: esc.celda, nx: esc.nx, ny: esc.ny, datos })),
    cargarImagen(a.laminaPequena, senal),
    pedir(a.vectores, senal).then((r) => r.json() as Promise<Vectores>),
    pedir(a.arboles, senal)
      .then((r) => r.arrayBuffer())
      .then((b) => decodificarArboles(b, esc)),
  ]);
  return { relieve, lamina, vectores, arboles };
}
