// Lectura de data/pistas/<id>.json y data/analitica/<id>.json al compilar (solo en el servidor)
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Analitica, DatosPistas } from './pistas.ts';

const carpeta = join(process.cwd(), 'data', 'pistas');

export function leerPistas(id: string): DatosPistas | null {
  const archivo = join(carpeta, `${id}.json`);
  if (!existsSync(archivo)) return null;
  const datos = JSON.parse(readFileSync(archivo, 'utf8')) as DatosPistas;
  return datos.pistas.length || datos.remontes.length ? datos : null;
}

/** Desnivel y pendiente de pistas y remontes medidos sobre el relieve (tools/3d/analitica.mjs), si los hay. */
export function leerAnalitica(id: string): Analitica | null {
  const archivo = join(process.cwd(), 'data', 'analitica', `${id}.json`);
  return existsSync(archivo) ? (JSON.parse(readFileSync(archivo, 'utf8')) as Analitica) : null;
}
