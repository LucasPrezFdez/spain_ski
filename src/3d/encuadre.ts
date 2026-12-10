// Vista de partida: la distancia justa para que quepan todas las pistas y remontes y, si la escena no trae rumbo,
// el rumbo desde el que el relieve tapa menos.
import { type PerspectiveCamera, Vector3 } from 'three';
import { posicionDe, type Encuadre } from './camara.ts';
import { altura, visible } from './relieve.ts';
import type { Relieve } from './tipos.ts';

/** Hasta `n` puntos repartidos por igual entre todos los vértices de las líneas (x, y, z…). */
export function muestrear(lineas: number[][], n = 400): Vector3[] {
  const total = lineas.reduce((s, l) => s + l.length / 3, 0);
  const salto = Math.max(1, total / n);
  const sal: Vector3[] = [];
  let k = 0,
    siguiente = 0;
  for (const l of lineas)
    for (let i = 0; i < l.length; i += 3, k++)
      if (k >= siguiente) {
        sal.push(new Vector3(l[i], l[i + 1], l[i + 2]));
        siguiente += salto;
      }
  return sal;
}

const v = new Vector3();

/** ¿Caben todos los puntos en pantalla, con un margen, desde este encuadre? */
function caben(camara: PerspectiveCamera, e: Encuadre, puntos: Vector3[]): boolean {
  camara.position.copy(posicionDe(e));
  camara.lookAt(e.objetivo);
  camara.updateMatrixWorld();
  for (const p of puntos) {
    v.copy(p).project(camara);
    if (v.z > 1 || Math.abs(v.x) > 0.9 || v.y > 0.8 || v.y < -0.88) return false;
  }
  return true;
}

/**
 * Distancia mínima (búsqueda binaria en escala logarítmica) a la que caben los puntos, sin bajar de `min`.
 */
function distanciaPara(camara: PerspectiveCamera, e: Encuadre, puntos: Vector3[], max: number, min: number): number {
  let lo = min,
    hi = max;
  if (!caben(camara, { ...e, distancia: hi }, puntos)) return hi;
  if (caben(camara, { ...e, distancia: lo }, puntos)) return lo;
  for (let i = 0; i < 24; i++) {
    const medio = Math.sqrt(lo * hi);
    if (caben(camara, { ...e, distancia: medio }, puntos)) hi = medio;
    else lo = medio;
  }
  return hi;
}

/** Centro vertical (en coordenadas de pantalla, de −1 a 1) de los puntos vistos desde el encuadre. */
function centroVertical(camara: PerspectiveCamera, e: Encuadre, puntos: Vector3[]): number {
  camara.position.copy(posicionDe(e));
  camara.lookAt(e.objetivo);
  camara.updateMatrixWorld();
  let min = Infinity,
    max = -Infinity;
  for (const p of puntos) {
    v.copy(p).project(camara);
    min = Math.min(min, v.y);
    max = Math.max(max, v.y);
  }
  // Un poco por encima del centro: arriba van los nombres de las cumbres
  return (min + max) / 2 + 0.04;
}

/** Fracción de los puntos que se ven desde la cámara (sin relieve por medio). */
function fraccionVisible(r: Relieve, e: Encuadre, puntos: Vector3[]): number {
  const ojo = posicionDe(e);
  let n = 0;
  for (const p of puntos) if (visible(r, ojo, p.x, p.y, p.z + 3, 4)) n++;
  return puntos.length ? n / puntos.length : 1;
}

/** Metros desde los que se mira, como poco, al abrir una escena. */
export const DISTANCIA_MINIMA = 2000;

export function encuadreInicial(
  camara: PerspectiveCamera,
  r: Relieve,
  puntos: Vector3[],
  rumboPreferido: number | null,
  inclinacion: number,
): Encuadre {
  const prueba = camara.clone();
  prueba.updateProjectionMatrix();
  const maxDist = Math.max(r.nx, r.ny) * r.celda * 2;
  // Las estaciones pequeñas no se miran de cerca: con el valle y las cumbres alrededor se entiende dónde están
  const minDist = Math.min(DISTANCIA_MINIMA, maxDist);
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const p of puntos) {
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    y0 = Math.min(y0, p.y);
    y1 = Math.max(y1, p.y);
  }
  if (!puntos.length) {
    x0 = x1 = r.x0 + ((r.nx - 1) * r.celda) / 2;
    y0 = y1 = r.y0 + ((r.ny - 1) * r.celda) / 2;
  }
  const cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2;
  const objetivo = new Vector3(cx, cy, altura(r, cx, cy));
  const con = (rumbo: number): Encuadre => {
    let e: Encuadre = { objetivo, distancia: maxDist, rumbo, inclinacion };
    e = { ...e, distancia: distanciaPara(prueba, e, puntos, maxDist, minDist) };
    // Centrado en vertical: se adelanta o se retrasa el objetivo hasta que el dominio queda en medio de la pantalla
    for (let i = 0; i < 3; i++) {
      const medio = centroVertical(prueba, e, puntos);
      if (Math.abs(medio) < 0.03) break;
      const fondo = (e.distancia * Math.tan((prueba.fov * Math.PI) / 360)) / Math.sin((inclinacion * Math.PI) / 180);
      const ang = (rumbo * Math.PI) / 180;
      const x = e.objetivo.x + Math.sin(ang) * medio * fondo,
        y = e.objetivo.y + Math.cos(ang) * medio * fondo;
      e = { ...e, objetivo: new Vector3(x, y, altura(r, x, y)) };
      e = { ...e, distancia: distanciaPara(prueba, e, puntos, maxDist, minDist) };
    }
    return e;
  };
  const candidatos = Array.from({ length: 8 }, (_, i) => i * 45);
  const puntuados = candidatos.map((rumbo) => {
    const e = con(rumbo);
    return { e, vis: fraccionVisible(r, e, puntos) };
  });
  const mejor = puntuados.reduce((a, b) => (b.vis > a.vis + 0.01 ? b : a));
  if (rumboPreferido != null) {
    const preferido = con(rumboPreferido);
    // La ladera principal manda salvo que el relieve tape bastante más que desde el mejor rumbo
    if (fraccionVisible(r, preferido, puntos) >= mejor.vis - 0.08) return preferido;
  }
  return mejor.e;
}
