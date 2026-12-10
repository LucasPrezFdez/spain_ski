// Formato de los recursos 3D de cada estación (los escribe tools/3d/salida.mjs en public/3d/).
// Coordenadas en metros locales: x hacia el este, y hacia el norte, desde el origen de la escena.

export type { EscenaManifiesto, Manifiesto, Arbol } from '../lib/relieve.ts';

/** Medidas de una pista agrupada por nombre y dificultad (data/analitica). */
export interface GrupoPista {
  n: string;
  d: string;
  longitud: number;
  salida?: number;
  llegada?: number;
  desnivel?: number;
  media?: number;
  maxima?: number;
  min?: number;
  max?: number;
  subida?: number;
}

export interface PistaVector {
  id: number;
  n: string;
  d: string;
  /** 1 si es un área (snowpark, zona de debutantes) */
  a?: number;
  /** Índice en `grupos` */
  g?: number;
  /** x, y, x, y… */
  c: number[];
}

/** Apoyo de un remonte: x, y, cota del suelo y altura del cable sobre el suelo. */
export type Torre = [number, number, number, number];

export interface RemonteVector {
  id: number;
  n: string;
  t: string;
  c: number[];
  torres?: Torre[];
  cap?: number;
  pl?: number;
  desnivel?: number;
  longitud?: number;
  inclinacion?: number;
  velocidad?: number;
}

export interface Vectores {
  grupos: GrupoPista[];
  pistas: PistaVector[];
  remontes: RemonteVector[];
  cumbres: { n: string; ele?: number; p: [number, number]; z: number }[];
  collados: { n: string; ele?: number; p: [number, number] }[];
  refugios: { n: string; p: [number, number] }[];
  pueblos: { n: string; t: string; p: [number, number] }[];
  edificios: { c: number[]; h?: number }[];
}

/** Rejilla de alturas en metros: `nx`×`ny` nodos, filas de sur a norte. */
/** Altura del suelo dibujado en (x, y): la malla del terreno con el paso de la gama elegida. */
export type Suelo = (x: number, y: number) => number;

export interface Relieve {
  x0: number;
  y0: number;
  celda: number;
  nx: number;
  ny: number;
  datos: Float32Array;
}

export type Gama = 'alta' | 'baja';
