// Pistas y remontes de OpenStreetMap de una estación (data/pistas/<id>.json, de tools/build-pistas.mjs)
import { DIFICULTADES, esDificultad, nombreRemonte, type Dificultad } from './dificultad.ts';
import { fmtKm, fmtN } from './formato.ts';
import { norm } from './texto.ts';

export interface PistaOsm {
  id: number;
  /** Nombre ('' si no tiene) */
  n: string;
  d: string;
  /** 1 si es un área (p. ej. un snowpark) y no una línea */
  a: number;
  c: [number, number][];
  /** Longitud en metros */
  l: number;
}
export interface RemonteOsm {
  id: number;
  n: string;
  t: string;
  c: [number, number][];
  l: number;
  /** Capacidad (personas por hora) */
  cap?: number;
  /** Plazas por silla o cabina */
  pl?: number;
  /** Duración del trayecto en segundos */
  dur?: number;
  /** Desembragable */
  des?: number;
  bur?: number;
  cal?: number;
  /** Desnivel declarado en OSM (aerialway:difference), en metros */
  dif?: number;
  /** Longitud declarada en OSM (aerialway:length), en metros */
  lon?: number;
}
export interface DatosPistas {
  pistas: PistaOsm[];
  remontes: RemonteOsm[];
}

/** Medidas de una pista (o de los tramos que comparten nombre y dificultad) sobre el relieve del IGN. */
export interface MedidasPista {
  n: string;
  d: string;
  /** Tramos de OSM que la forman */
  ids: number[];
  /** Longitud real (siguiendo el terreno), en metros */
  longitud: number;
  // Bajadas: cotas de salida y llegada, desnivel y pendiente (%) media y del tramo de 100 m más empinado
  salida?: number;
  llegada?: number;
  desnivel?: number;
  media?: number;
  maxima?: number;
  // Circuitos nórdicos y de trineo: cotas extremas y subida acumulada
  min?: number;
  max?: number;
  subida?: number;
}
export interface MedidasRemonte {
  id: number;
  base: number;
  cima: number;
  desnivel: number;
  /** Longitud inclinada, en metros */
  longitud: number;
  /** Inclinación media, en % */
  inclinacion: number;
  /** Velocidad media en m/s, si OSM da la duración */
  velocidad?: number;
}
/** data/analitica/<id>.json, de tools/3d/analitica.mjs */
export interface Analitica {
  cotas: { min: number; max: number };
  /** Hacia dónde se baja, en grados desde el norte */
  orientacion: { grados: number; rumbo: string } | null;
  pistas: MedidasPista[];
  remontes: MedidasRemonte[];
}

const claveMedidas = (dificultad: string, nombre: string) => `${dificultad}|${norm(nombre)}`;

export interface PistaAgrupada {
  nombre: string;
  /** Metros, sumando los tramos que comparten nombre y dificultad */
  metros: number;
  tramos: number;
  /** Desnivel y pendiente medidos sobre el relieve, si hay analítica */
  medidas?: MedidasPista;
}
export interface GrupoDificultad {
  dificultad: Dificultad;
  metros: number;
  pistas: PistaAgrupada[];
  /** Tramos sin nombre en OpenStreetMap */
  sinNombre: number;
}

/**
 * Agrupa los tramos de OSM por dificultad y nombre, en el orden de las dificultades (verde → negra → …).
 * Con `analitica`, cada pista con nombre lleva sus medidas sobre el relieve.
 */
export function agruparPistas(pistas: readonly PistaOsm[], analitica?: Analitica | null): GrupoDificultad[] {
  const medidas = new Map(analitica?.pistas.filter((m) => m.n).map((m) => [claveMedidas(m.d, m.n), m] as const));
  const grupos = new Map<Dificultad, GrupoDificultad>();
  for (const p of pistas) {
    const dificultad: Dificultad = esDificultad(p.d) ? p.d : 'sin-dato';
    let g = grupos.get(dificultad);
    if (!g) grupos.set(dificultad, (g = { dificultad, metros: 0, pistas: [], sinNombre: 0 }));
    g.metros += p.l;
    const nombre = p.n.trim();
    if (!nombre) {
      g.sinNombre++;
      continue;
    }
    const igual = g.pistas.find((x) => norm(x.nombre) === norm(nombre));
    if (igual) {
      igual.metros += p.l;
      igual.tramos++;
    } else g.pistas.push({ nombre, metros: p.l, tramos: 1 });
  }
  for (const g of grupos.values())
    for (const p of g.pistas) {
      const m = medidas.get(claveMedidas(g.dificultad, p.nombre));
      if (m) p.medidas = m;
    }
  for (const g of grupos.values()) g.pistas.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
  return [...grupos.values()].sort((a, b) => DIFICULTADES[a.dificultad].orden - DIFICULTADES[b.dificultad].orden);
}

const SUSTANTIVO: Partial<Record<Dificultad, [string, string]>> = {
  nordica: ['circuito', 'circuitos'],
  itinerario: ['itinerario', 'itinerarios'],
  snowpark: ['snowpark', 'snowparks'],
};

/** Cómo se llama cada pista de una dificultad, en singular y plural («circuito», «circuitos»). */
export const sustantivoPista = (d: Dificultad): [string, string] => SUSTANTIVO[d] ?? ['pista', 'pistas'];

/**
 * Resumen de un grupo: cuántas pistas con nombre y cuántos kilómetros («14 pistas · 23 km»). Si ninguna tiene
 * nombre en OSM, cuenta los tramos.
 */
export function resumenGrupo(g: GrupoDificultad): string {
  const cuenta = (x: number, [uno, varios]: [string, string]) => `${fmtN(x)} ${x === 1 ? uno : varios}`;
  const cuantas = g.pistas.length
    ? cuenta(g.pistas.length, sustantivoPista(g.dificultad))
    : cuenta(g.sinNombre, ['tramo', 'tramos']);
  return `${cuantas} · ${fmtKm(g.metros / 1000)}`;
}

export interface RemonteLista {
  nombre: string;
  tipo: string;
  metros: number;
  capacidad: number | null;
  plazas: number | null;
  /** Desnivel medido sobre el relieve, si hay analítica */
  desnivel: number | null;
}

/** Remontes por orden alfabético (los que no tienen nombre, al final y nombrados por su tipo). */
export function listaRemontes(remontes: readonly RemonteOsm[], analitica?: Analitica | null): RemonteLista[] {
  const medidas = new Map(analitica?.remontes.map((m) => [m.id, m] as const));
  return remontes
    .map((r) => ({
      nombre: r.n.trim(),
      tipo: nombreRemonte(r.t),
      metros: r.l,
      capacidad: r.cap ?? null,
      plazas: r.pl ?? null,
      desnivel: medidas.get(r.id)?.desnivel ?? null,
    }))
    .sort((a, b) =>
      !a.nombre !== !b.nombre ? (a.nombre ? -1 : 1) : a.nombre.localeCompare(b.nombre, 'es', { numeric: true }),
    );
}
