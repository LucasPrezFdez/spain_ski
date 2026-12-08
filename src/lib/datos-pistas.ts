// Lectura de data/pistas/<id>.json al compilar (solo en el servidor)
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DatosPistas } from './pistas.ts';

const carpeta = join(process.cwd(), 'data', 'pistas');

export function leerPistas(id: string): DatosPistas | null {
  const archivo = join(carpeta, `${id}.json`);
  if (!existsSync(archivo)) return null;
  const datos = JSON.parse(readFileSync(archivo, 'utf8')) as DatosPistas;
  return datos.pistas.length || datos.remontes.length ? datos : null;
}
