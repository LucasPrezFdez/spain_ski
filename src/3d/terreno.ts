// Terreno: malla de rejilla con la lámina pintada (sin luces, para que los colores salgan tal cual) y un zócalo
// de diorama con estratos en los bordes.
import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from 'three';
import { nodos } from './relieve.ts';
import type { Relieve } from './tipos.ts';

/** Altura del zócalo bajo la cota mínima de la escena. */
export const zocalo = (r: Relieve, cotaMin: number): number => {
  const ancho = Math.max((r.nx - 1) * r.celda, (r.ny - 1) * r.celda);
  return cotaMin - Math.max(60, ancho * 0.025);
};

/**
 * Malla del terreno. Con `paso` 2 (gama baja) usa un nodo de cada dos, siempre con el último para no recortar.
 * Las coordenadas UV salen de la posición, así que la lámina cae en su sitio aunque cambie la malla.
 */
export function crearTerreno(r: Relieve, lamina: Texture, paso: number): Mesh<BufferGeometry, MeshBasicMaterial> {
  const is = nodos(r.nx, paso),
    js = nodos(r.ny, paso);
  const ancho = (r.nx - 1) * r.celda,
    alto = (r.ny - 1) * r.celda;
  const pos = new Float32Array(is.length * js.length * 3);
  const uv = new Float32Array(is.length * js.length * 2);
  let p = 0,
    q = 0;
  for (const j of js)
    for (const i of is) {
      pos[p++] = r.x0 + i * r.celda;
      pos[p++] = r.y0 + j * r.celda;
      pos[p++] = r.datos[j * r.nx + i]!;
      uv[q++] = (i * r.celda) / ancho;
      uv[q++] = (j * r.celda) / alto;
    }
  const w = is.length,
    h = js.length;
  const indices = new Uint32Array((w - 1) * (h - 1) * 6);
  let k = 0;
  for (let j = 0; j < h - 1; j++)
    for (let i = 0; i < w - 1; i++) {
      const a = j * w + i,
        b = a + 1,
        c = a + w,
        d = c + 1;
      // Diagonal más corta en altura: menos aristas falsas en las crestas
      const za = pos[a * 3 + 2]!,
        zb = pos[b * 3 + 2]!,
        zc = pos[c * 3 + 2]!,
        zd = pos[d * 3 + 2]!;
      if (Math.abs(za - zd) <= Math.abs(zb - zc)) {
        indices.set([a, b, d, a, d, c], k);
      } else {
        indices.set([a, b, c, b, d, c], k);
      }
      k += 6;
    }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setAttribute('uv', new BufferAttribute(uv, 2));
  geo.setIndex(new BufferAttribute(indices, 1));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  // El desplazamiento de polígono empuja el terreno hacia el fondo: las pistas, pegadas a él, no se hunden
  const mat = new MeshBasicMaterial({
    map: lamina,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 2,
  });
  const malla = new Mesh(geo, mat);
  malla.name = 'terreno';
  return malla;
}

/**
 * Altura de la malla en (x, y) tal y como se dibuja (por los mismos triángulos), para medir si algo queda
 * enterrado. `paso` es el de crearTerreno.
 */
export function alturaMalla(r: Relieve, paso: number, x: number, y: number): number {
  const celda = r.celda * paso;
  const fx = Math.min(Math.max((x - r.x0) / celda, 0), (r.nx - 1) / paso - 1e-6);
  const fy = Math.min(Math.max((y - r.y0) / celda, 0), (r.ny - 1) / paso - 1e-6);
  const i = Math.floor(fx),
    j = Math.floor(fy);
  const tx = fx - i,
    ty = fy - j;
  const z = (ii: number, jj: number) => r.datos[Math.min(jj * paso, r.ny - 1) * r.nx + Math.min(ii * paso, r.nx - 1)]!;
  const za = z(i, j),
    zb = z(i + 1, j),
    zc = z(i, j + 1),
    zd = z(i + 1, j + 1);
  if (Math.abs(za - zd) <= Math.abs(zb - zc)) {
    // Triángulos a-b-d y a-d-c
    return tx >= ty ? za + (zb - za) * tx + (zd - zb) * ty : za + (zd - zc) * tx + (zc - za) * ty;
  }
  // Triángulos a-b-c y b-d-c
  return tx + ty <= 1 ? za + (zb - za) * tx + (zc - za) * ty : zd + (zc - zd) * (1 - tx) + (zb - zd) * (1 - ty);
}

/** Textura de estratos: bandas de tierra y roca que se repiten en vertical. */
function texturaEstratos(): DataTexture {
  const bandas = ['#d8cfc2', '#cdbfae', '#d3c8ba', '#bfae99', '#c9bcab', '#b5a28c', '#c4b6a4', '#ab977f'];
  const datos = new Uint8Array(bandas.length * 4);
  bandas.forEach((c, i) => {
    const n = parseInt(c.slice(1), 16);
    datos.set([(n >> 16) & 255, (n >> 8) & 255, n & 255, 255], i * 4);
  });
  const t = new DataTexture(datos, 1, bandas.length);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = NearestFilter;
  t.minFilter = NearestFilter;
  t.needsUpdate = true;
  return t;
}

/**
 * Zócalo del diorama: paredes desde el borde del terreno hasta una base plana. Cada cara lleva un tono distinto
 * (luz del noroeste) y los estratos van en bandas de altura fija, así que casan entre caras.
 */
export function crearZocalo(r: Relieve, base: number, paso: number): Mesh<BufferGeometry, MeshBasicMaterial> {
  const is = nodos(r.nx, paso),
    js = nodos(r.ny, paso);
  const BANDA = 22; // metros por banda
  const N_BANDAS = 8;
  const lados: { pts: [number, number][]; tono: number }[] = [
    // Sur (de oeste a este), este (de sur a norte), norte (de este a oeste), oeste (de norte a sur)
    { pts: is.map((i) => [i, 0]), tono: 0.92 },
    { pts: js.map((j) => [r.nx - 1, j]), tono: 0.78 },
    { pts: [...is].reverse().map((i) => [i, r.ny - 1]), tono: 1 },
    { pts: [...js].reverse().map((j) => [0, j]), tono: 0.86 },
  ];
  const pos: number[] = [],
    uv: number[] = [],
    col: number[] = [],
    idx: number[] = [];
  for (const lado of lados) {
    const inicio = pos.length / 3;
    let s = 0;
    lado.pts.forEach(([i, j], n) => {
      const x = r.x0 + i * r.celda,
        y = r.y0 + j * r.celda,
        z = r.datos[j * r.nx + i]!;
      if (n) {
        const [pi, pj] = lado.pts[n - 1]!;
        s += Math.hypot(i - pi, j - pj) * r.celda;
      }
      // Arriba y abajo; v en bandas desde la base
      pos.push(x, y, z, x, y, base);
      uv.push(s / 500, (z - base) / (BANDA * N_BANDAS), s / 500, 0);
      // Más oscuro cerca de la base
      col.push(lado.tono, lado.tono, lado.tono, lado.tono * 0.82, lado.tono * 0.82, lado.tono * 0.82);
      if (n) {
        const a = inicio + (n - 1) * 2,
          b = a + 1,
          c = a + 2,
          d = a + 3;
        idx.push(a, b, c, c, b, d);
      }
    });
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geo.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  geo.setIndex(idx);
  const mat = new MeshBasicMaterial({ map: texturaEstratos(), vertexColors: true, side: DoubleSide });
  const malla = new Mesh(geo, mat);
  malla.name = 'zocalo';
  return malla;
}
