// Ruido determinista para la lámina y los árboles: siempre el mismo resultado para la misma escena

/** Entero de 32 bits mezclado a partir de dos coordenadas enteras y una semilla. */
export function hash(x, y, semilla = 0) {
  let h = (Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(semilla | 0, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}
/** Número en [0, 1) para la celda (x, y). */
export const azar = (x, y, semilla = 0) => hash(x, y, semilla) / 4294967296;

const suave = (t) => t * t * (3 - 2 * t);

/** Ruido de valor en [0, 1] con interpolación suave; `escala` en las mismas unidades que x e y. */
export function ruido(x, y, escala, semilla = 0) {
  const fx = x / escala,
    fy = y / escala;
  const i = Math.floor(fx),
    j = Math.floor(fy);
  const tx = suave(fx - i),
    ty = suave(fy - j);
  const a = azar(i, j, semilla),
    b = azar(i + 1, j, semilla),
    c = azar(i, j + 1, semilla),
    d = azar(i + 1, j + 1, semilla);
  return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
}

/** Suma de octavas de ruido, normalizada a [0, 1]. */
export function fbm(x, y, escala, octavas = 3, semilla = 0) {
  let s = 0,
    peso = 1,
    total = 0;
  for (let o = 0; o < octavas; o++) {
    s += ruido(x, y, escala, semilla + o * 101) * peso;
    total += peso;
    escala /= 2;
    peso /= 2;
  }
  return s / total;
}

/** Generador pseudoaleatorio (mulberry32). */
export function generador(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Semilla estable a partir de un texto (el id de la escena). */
export function semillaDe(texto) {
  let h = 2166136261;
  for (const c of texto) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
}
