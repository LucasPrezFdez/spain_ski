// Pistas y remontes de OpenStreetMap de una estación (data/pistas/<id>.json, de tools/build-pistas.mjs)
import { DIFICULTADES, esDificultad, nombreRemonte, type Dificultad } from './dificultad.ts';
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

export interface PistaAgrupada {
  nombre: string;
  /** Metros, sumando los tramos que comparten nombre y dificultad */
  metros: number;
  tramos: number;
}
export interface GrupoDificultad {
  dificultad: Dificultad;
  metros: number;
  pistas: PistaAgrupada[];
  /** Tramos sin nombre en OpenStreetMap */
  sinNombre: number;
}

/** Agrupa los tramos de OSM por dificultad y nombre, en el orden de las dificultades (verde → negra → …). */
export function agruparPistas(pistas: readonly PistaOsm[]): GrupoDificultad[] {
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
  for (const g of grupos.values()) g.pistas.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
  return [...grupos.values()].sort((a, b) => DIFICULTADES[a.dificultad].orden - DIFICULTADES[b.dificultad].orden);
}

export interface RemonteLista {
  nombre: string;
  tipo: string;
  metros: number;
  capacidad: number | null;
  plazas: number | null;
}

/** Remontes por orden alfabético (los que no tienen nombre, al final y nombrados por su tipo). */
export function listaRemontes(remontes: readonly RemonteOsm[]): RemonteLista[] {
  return remontes
    .map((r) => ({
      nombre: r.n.trim(),
      tipo: nombreRemonte(r.t),
      metros: r.l,
      capacidad: r.cap ?? null,
      plazas: r.pl ?? null,
    }))
    .sort((a, b) =>
      !a.nombre !== !b.nombre ? (a.nombre ? -1 : 1) : a.nombre.localeCompare(b.nombre, 'es', { numeric: true }),
    );
}
