// Filtros, orden y resumen de la portada (los aplica src/scripts/portada.ts en el navegador)
import { distKm, type Punto } from './distancia.ts';
import type { ClaveEstado, Estado } from './estado.ts';
import { fmtDLargo } from './formato.ts';
import { norm } from './texto.ts';

/** Lo que el navegador necesita de cada estación para filtrar, ordenar y pintar el mapa */
export interface FichaIndice {
  id: string;
  nombre: string;
  tipo: 'alpina' | 'nordica' | 'indoor';
  estado: 'operativa' | 'cerrada' | 'incierta';
  lat: number;
  lng: number;
  /** Forfait de día de esta temporada (null si no es comparable) */
  precio: number | null;
  km: number | null;
  provincia: string;
  /** Nombre, localidad, provincia y comunidad, sin tildes, para la búsqueda */
  busca: string;
}

export type Tipo = 'todas' | 'alpina' | 'nordica';
export type Orden = 'estado' | 'distancia' | 'nombre' | 'precio' | 'km';

export interface Filtros {
  q: string;
  tipo: Tipo;
  abiertas: boolean;
  cerradas: boolean;
  orden: Orden;
}

export const FILTROS_INICIALES: Filtros = { q: '', tipo: 'todas', abiertas: false, cerradas: false, orden: 'estado' };

const TIPOS: readonly Tipo[] = ['todas', 'alpina', 'nordica'];
const ORDENES: readonly Orden[] = ['estado', 'distancia', 'nombre', 'precio', 'km'];
const esTipo = (v: unknown): v is Tipo => TIPOS.includes(v as Tipo);
const esOrden = (v: unknown): v is Orden => ORDENES.includes(v as Orden);

/** ¿Se muestra la estación con estos filtros? (las pistas cubiertas solo aparecen con «Todas») */
export function pasaFiltros(f: FichaIndice, filtros: Filtros, clave: ClaveEstado): boolean {
  if (filtros.tipo !== 'todas' && f.tipo !== filtros.tipo) return false;
  if (filtros.abiertas && clave !== 'abierta') return false;
  if (!filtros.cerradas && f.estado === 'cerrada') return false;
  const q = norm(filtros.q).trim();
  if (q && !q.split(/\s+/).every((p) => f.busca.includes(p))) return false;
  return true;
}

export interface ConDistancia {
  f: FichaIndice;
  /** km en línea recta desde la ubicación del usuario (null sin ubicación) */
  d: number | null;
  /** Clave para el orden por estado (ver claveOrdenEstado) */
  e?: number;
}

const RANGO: Record<ClaveEstado, number> = { abierta: 0, pronto: 1, info: 2, cerrada: 3 };

/** Abiertas primero; luego las que abren pronto (por fecha de apertura), las demás en temporada y las cerradas */
export const claveOrdenEstado = (estado: Pick<Estado, 'clave' | 'inicio'>): number =>
  RANGO[estado.clave] * 1e13 + (estado.clave === 'pronto' && estado.inicio ? estado.inicio.getTime() : 0);

const porNombre = (a: ConDistancia, b: ConDistancia) => a.f.nombre.localeCompare(b.f.nombre, 'es');
/** Los que no tienen el dato van al final */
const nulosAlFinal = (x: number | null, y: number | null) => (x == null ? (y == null ? 0 : 1) : y == null ? -1 : x - y);

export function ordenar<T extends ConDistancia>(lista: readonly T[], orden: Orden): T[] {
  const cmp: Record<Orden, (a: T, b: T) => number> = {
    estado: (a, b) => nulosAlFinal(a.e ?? null, b.e ?? null) || porNombre(a, b),
    distancia: (a, b) => nulosAlFinal(a.d, b.d) || porNombre(a, b),
    nombre: porNombre,
    precio: (a, b) => nulosAlFinal(a.f.precio, b.f.precio) || porNombre(a, b),
    // De más a menos km
    km: (a, b) => nulosAlFinal(a.f.km == null ? null : -a.f.km, b.f.km == null ? null : -b.f.km) || porNombre(a, b),
  };
  return [...lista].sort(cmp[orden]);
}

export interface PuntoResumen {
  titulo: string;
  /** Texto cuando no hay ninguna */
  ninguna: string;
  elegida: ConDistancia | null;
}

const RADIO_BARATA_KM = 300;

/** Las tres respuestas rápidas cuando se sabe desde dónde sale el usuario */
export function resumenCerca(
  fichas: readonly FichaIndice[],
  claves: ReadonlyMap<string, ClaveEstado>,
  desde: Punto,
): PuntoResumen[] {
  const todas = fichas.map((f) => ({ f, d: distKm(desde, f) }));
  const masCercana = (l: ConDistancia[]) => l.sort((a, b) => a.d! - b.d!)[0] ?? null;
  const baratas = todas
    .filter((x) => x.f.tipo === 'alpina' && x.f.estado === 'operativa' && x.f.precio != null && x.d <= RADIO_BARATA_KM)
    .sort((a, b) => a.f.precio! - b.f.precio! || a.d - b.d);
  return [
    {
      titulo: 'La más cercana',
      ninguna: 'Ninguna.',
      elegida: masCercana(todas.filter((x) => x.f.estado === 'operativa' && x.f.tipo !== 'indoor')),
    },
    {
      titulo: 'La más cercana abierta hoy',
      ninguna: 'Hoy no hay ninguna abierta.',
      elegida: masCercana(todas.filter((x) => claves.get(x.f.id) === 'abierta')),
    },
    {
      titulo: `Forfait alpino más barato a menos de ${RADIO_BARATA_KM} km`,
      ninguna: `No hay estaciones alpinas a menos de ${RADIO_BARATA_KM} km.`,
      elegida: baratas[0] ?? null,
    },
  ];
}

/** Filtros de la dirección (?q=&tipo=&abiertas=1&cerradas=1&orden=) sobre los guardados */
export function filtrosDeURL(params: URLSearchParams, base: Filtros): Filtros {
  const f = { ...base };
  if (params.has('q')) f.q = params.get('q') ?? '';
  const tipo = params.get('tipo');
  if (esTipo(tipo)) f.tipo = tipo;
  if (params.has('abiertas')) f.abiertas = params.get('abiertas') === '1';
  if (params.has('cerradas')) f.cerradas = params.get('cerradas') === '1';
  const orden = params.get('orden');
  if (esOrden(orden)) f.orden = orden;
  return f;
}

/**
 * Dirección compartible con los filtros que no son los de por defecto y el punto de partida
 * (`desde`: null si no se comparte, como la ubicación del GPS)
 */
export function urlDeFiltros(f: Filtros, desde: string | null, hayUbicacion = desde != null): URLSearchParams {
  const p = new URLSearchParams();
  if (desde) p.set('desde', desde);
  if (f.q.trim()) p.set('q', f.q.trim());
  if (f.tipo !== 'todas') p.set('tipo', f.tipo);
  if (f.abiertas) p.set('abiertas', '1');
  if (f.cerradas) p.set('cerradas', '1');
  if (f.orden !== ordenPorDefecto(hayUbicacion)) p.set('orden', f.orden);
  return p;
}

export const ordenPorDefecto = (hayUbicacion: boolean): Orden => (hayUbicacion ? 'distancia' : 'estado');

/** Filtros guardados en el navegador (sin la búsqueda de texto); versión 3 del formato */
export function filtrosGuardados(json: string | null): Filtros {
  try {
    const g = JSON.parse(json ?? 'null') as Partial<Filtros> & { v?: number };
    if (!g || g.v !== 3) return { ...FILTROS_INICIALES };
    return {
      q: '',
      tipo: esTipo(g.tipo) ? g.tipo : 'todas',
      abiertas: g.abiertas === true,
      cerradas: g.cerradas === true,
      orden: esOrden(g.orden) ? g.orden : FILTROS_INICIALES.orden,
    };
  } catch {
    return { ...FILTROS_INICIALES };
  }
}

export const filtrosAGuardar = (f: Filtros): string =>
  JSON.stringify({ v: 3, tipo: f.tipo, abiertas: f.abiertas, cerradas: f.cerradas, orden: f.orden });

/**
 * Titular de la portada: cuántas estaciones abren hoy. Si el último parte ya no vale (`conParte` falso), no se sabe
 * cuántas abren y el titular dice solo cuántas hay: «hoy no hay ninguna abierta» sería falso.
 */
export const titularPortada = (abiertas: number, total: number, conParte: boolean): string =>
  !conParte
    ? `${total} estaciones de esquí en España`
    : abiertas === 0
      ? 'Hoy no hay estaciones abiertas'
      : abiertas === 1
        ? '1 estación de esquí abierta hoy'
        : `${abiertas} estaciones de esquí abiertas hoy`;

/** Línea bajo el titular: de qué parte salen las cifras */
export const resumenPortada = (total: number, parte: Date | null, conParte: boolean): string =>
  conParte && parte
    ? `De las ${total} de España, según el parte del ${fmtDLargo(parte, false)}.`
    : parte
      ? `El último parte es del ${fmtDLargo(parte, false)}; hasta el siguiente, cada estación muestra sus fechas de temporada.`
      : 'Sin parte de nieve: cada estación muestra sus fechas de temporada.';
