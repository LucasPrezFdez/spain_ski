// Consultas sobre el relieve de una escena: altura, extensión y si un punto se ve desde la cámara.
import type { Relieve } from './tipos.ts';

/** Altura (m) en (x, y) por interpolación bilineal; fuera de la rejilla, la del borde. */
export function altura(r: Relieve, x: number, y: number): number {
  const fx = Math.min(Math.max((x - r.x0) / r.celda, 0), r.nx - 1.000001);
  const fy = Math.min(Math.max((y - r.y0) / r.celda, 0), r.ny - 1.000001);
  const i = Math.floor(fx),
    j = Math.floor(fy);
  const tx = fx - i,
    ty = fy - j;
  const k = j * r.nx + i,
    d = r.datos;
  return (d[k]! * (1 - tx) + d[k + 1]! * tx) * (1 - ty) + (d[k + r.nx]! * (1 - tx) + d[k + r.nx + 1]! * tx) * ty;
}

/** Medio lado de la escena y su centro, en metros locales. */
export function extension(r: Relieve): { ancho: number; alto: number; cx: number; cy: number } {
  const ancho = (r.nx - 1) * r.celda,
    alto = (r.ny - 1) * r.celda;
  return { ancho, alto, cx: r.x0 + ancho / 2, cy: r.y0 + alto / 2 };
}

export const dentro = (r: Relieve, x: number, y: number): boolean =>
  x >= r.x0 && y >= r.y0 && x <= r.x0 + (r.nx - 1) * r.celda && y <= r.y0 + (r.ny - 1) * r.celda;

/**
 * ¿Se ve el punto (x, y, z) desde el ojo? Recorre el rayo sobre el relieve y lo da por tapado si el terreno queda
 * por encima de la línea de vista con un margen. Sirve para ocultar etiquetas detrás de una montaña.
 */
export function visible(
  r: Relieve,
  ojo: { x: number; y: number; z: number },
  x: number,
  y: number,
  z: number,
  margen = 6,
): boolean {
  const dx = x - ojo.x,
    dy = y - ojo.y,
    dz = z - ojo.z;
  const largo = Math.hypot(dx, dy);
  const pasos = Math.min(64, Math.max(8, Math.ceil(largo / (r.celda * 2))));
  // Se empieza un poco lejos del ojo y se para antes del punto, que ya está sobre el suelo
  for (let s = 1; s < pasos; s++) {
    const t = s / pasos;
    if (t > 0.97) break;
    const px = ojo.x + dx * t,
      py = ojo.y + dy * t;
    if (!dentro(r, px, py)) continue;
    if (altura(r, px, py) > ojo.z + dz * t + margen) return false;
  }
  return true;
}

/** Índices de los nodos que se usan con un paso dado, siempre con el último (para no recortar la escena). */
export function nodos(n: number, paso: number): number[] {
  const sal: number[] = [];
  for (let i = 0; i < n - 1; i += paso) sal.push(i);
  sal.push(n - 1);
  return sal;
}
