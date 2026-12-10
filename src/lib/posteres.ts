// Pósteres del visor 3D (tools/3d/posteres.mjs): índice public/3d/posteres.json, leído al compilar
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface Poster {
  /** 1200 × 630 (JPEG), para compartir */
  og: string;
  /** 800 × 420 (WebP), reserva del visor */
  reserva: string;
}

let indice: Record<string, Poster> | null = null;

export function posterDe(id: string): Poster | null {
  if (!indice) {
    const archivo = join(process.cwd(), 'public', '3d', 'posteres.json');
    indice = existsSync(archivo) ? (JSON.parse(readFileSync(archivo, 'utf8')) as Record<string, Poster>) : {};
  }
  return indice[id] ?? null;
}
