// Pistas pegadas al terreno: un borde blanco ancho y encima el color de la dificultad. Los itinerarios y los
// circuitos nórdicos van discontinuos. Todas las pistas van en pocas mallas (colores por vértice).
import { Color, Group } from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { DIFICULTADES, esDificultad, type Dificultad } from '../lib/dificultad.ts';
import { altura } from './relieve.ts';
import type { PistaVector, Relieve, Suelo } from './tipos.ts';

/** Metros sobre el suelo: con el desplazamiento de polígono del terreno basta para que no se hundan. */
export const ALZADO = 1.5;

/**
 * Puntos (x, y, z) de una polilínea pegada al terreno, con un vértice cada media celda como mucho. `suelo` es la
 * malla que se dibuja: en gama baja va a medio detalle y recorta las lomas, así que el relieve completo no vale.
 */
export function drapear(
  r: Relieve,
  c: number[],
  alzado = ALZADO,
  cerrar = false,
  suelo: Suelo = (x, y) => altura(r, x, y),
): number[] {
  const paso = r.celda / 2;
  const sal: number[] = [];
  const n = c.length / 2;
  const total = cerrar ? n + 1 : n;
  for (let k = 1; k < total; k++) {
    const ax = c[((k - 1) % n) * 2]!,
      ay = c[((k - 1) % n) * 2 + 1]!,
      bx = c[(k % n) * 2]!,
      by = c[(k % n) * 2 + 1]!;
    const trozos = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / paso));
    for (let s = k === 1 ? 0 : 1; s <= trozos; s++) {
      const t = s / trozos;
      const x = ax + (bx - ax) * t,
        y = ay + (by - ay) * t;
      sal.push(x, y, suelo(x, y) + alzado);
    }
  }
  return sal;
}

/** Pares de puntos consecutivos (lo que piden los segmentos de línea). */
function aSegmentos(puntos: number[], destino: number[]): void {
  for (let i = 3; i < puntos.length; i += 3) destino.push(...puntos.slice(i - 3, i + 3));
}

export interface PistaDibujada {
  pista: PistaVector;
  /** Puntos pegados al terreno (x, y, z…) */
  puntos: number[];
}

export interface CapaPistas {
  grupo: Group;
  dibujadas: PistaDibujada[];
  /** Resalta una pista (o ninguna) */
  resaltar(p: PistaVector | null): void;
  /** Quita del mapa las pistas de esas dificultades (la resaltada se sigue viendo) */
  filtrar(ocultas: ReadonlySet<Dificultad>): void;
  /** Si la pista está en el mapa: su dificultad no está oculta */
  seVe(p: PistaVector): boolean;
  materiales: LineMaterial[];
}

/** Dificultad de una pista, con las desconocidas como «sin clasificar». */
export const dificultadDe = (p: PistaVector): Dificultad => (esDificultad(p.d) ? p.d : 'sin-dato');

const colorDe = (d: string) => new Color(DIFICULTADES[esDificultad(d) ? d : 'sin-dato'].color);

interface OpcionesCapa {
  colores?: number[];
  color?: number;
  ancho: number;
  discontinua?: boolean;
  /** Los bordes no escriben profundidad: si no, el borde de un tramo vecino tapa el color del siguiente */
  borde?: boolean;
}

function capa(
  segmentos: number[],
  { colores, color = 0xffffff, ancho, discontinua = false, borde = false }: OpcionesCapa,
) {
  const geo = new LineSegmentsGeometry();
  geo.setPositions(segmentos);
  if (colores) geo.setColors(colores);
  const mat = new LineMaterial({
    linewidth: ancho,
    vertexColors: !!colores,
    color,
    dashed: discontinua,
    dashSize: 38,
    gapSize: 26,
    worldUnits: false,
    depthWrite: !borde,
  });
  const linea = new LineSegments2(geo, mat);
  if (discontinua) linea.computeLineDistances();
  return { linea, mat };
}

export function crearPistas(
  r: Relieve,
  pistas: PistaVector[],
  anchoBase = 1,
  suelo: Suelo = (x, y) => altura(r, x, y),
): CapaPistas {
  const grupo = new Group();
  grupo.name = 'pistas';
  const materiales: LineMaterial[] = [];
  const dibujadas: PistaDibujada[] = [];
  // Primero las áreas y después las líneas, de fácil a difícil: donde se cruzan, la más difícil queda encima
  const ordenDe = (p: PistaVector) => DIFICULTADES[dificultadDe(p)].orden;
  const orden = [...pistas].sort((a, b) => (b.a ? 1 : 0) - (a.a ? 1 : 0) || ordenDe(a) - ordenDe(b));
  for (const p of orden) {
    const puntos = drapear(r, p.c, ALZADO, !!p.a, suelo);
    if (puntos.length < 6) continue;
    dibujadas.push({ pista: p, puntos });
  }

  // Las líneas de todas las pistas visibles, en dos juegos (continuas y discontinuas). Se rehacen al filtrar
  let ocultas: ReadonlySet<Dificultad> = new Set();
  let base: LineSegments2[] = [];
  const construir = () => {
    for (const l of base) {
      grupo.remove(l);
      l.geometry.dispose();
      (l.material as LineMaterial).dispose();
    }
    base = [];
    materiales.length = 0;
    const conjuntos = {
      continua: { seg: [] as number[], col: [] as number[] },
      discontinua: { seg: [] as number[], col: [] as number[] },
    };
    for (const { pista: p, puntos } of dibujadas) {
      const dif = dificultadDe(p);
      if (ocultas.has(dif)) continue;
      const destino = DIFICULTADES[dif].discontinua ? conjuntos.discontinua : conjuntos.continua;
      const antes = destino.seg.length;
      aSegmentos(puntos, destino.seg);
      const c = colorDe(p.d);
      for (let i = antes; i < destino.seg.length; i += 3) destino.col.push(c.r, c.g, c.b);
    }
    for (const [clave, { seg, col }] of Object.entries(conjuntos)) {
      if (!seg.length) continue;
      const discontinua = clave === 'discontinua';
      // Borde blanco continuo debajo y color encima
      const borde = capa(seg, { ancho: 5.5 * anchoBase, borde: true });
      borde.linea.renderOrder = 1;
      const color = capa(seg, { colores: col, ancho: 3.5 * anchoBase, discontinua });
      color.linea.renderOrder = 2;
      base.push(borde.linea, color.linea);
      grupo.add(borde.linea, color.linea);
      materiales.push(borde.mat, color.mat);
    }
  };
  construir();

  // Resaltado: la pista elegida, más ancha y con borde oscuro, por encima de todo
  let resalte: LineSegments2[] = [];
  const resaltar = (p: PistaVector | null) => {
    for (const l of resalte) {
      grupo.remove(l);
      l.geometry.dispose();
      (l.material as LineMaterial).dispose();
    }
    resalte = [];
    if (!p) return;
    const seg: number[] = [];
    // Todos los tramos que comparten grupo (nombre y dificultad) con la elegida
    for (const d of dibujadas) if (d.pista === p || (p.g != null && d.pista.g === p.g)) aSegmentos(d.puntos, seg);
    if (!seg.length) return;
    const borde = capa(seg, { ancho: 9 * anchoBase, color: 0x0e1a2b, borde: true });
    const color = capa(seg, { ancho: 5 * anchoBase, color: colorDe(p.d).getHex() });
    borde.linea.renderOrder = 5;
    color.linea.renderOrder = 6;
    resalte = [borde.linea, color.linea];
    grupo.add(...resalte);
  };
  return {
    grupo,
    dibujadas,
    resaltar,
    materiales,
    filtrar(o) {
      ocultas = new Set(o);
      construir();
    },
    seVe: (p) => !ocultas.has(dificultadDe(p)),
  };
}
