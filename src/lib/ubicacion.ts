// Ubicación del usuario escrita a mano: ciudades conocidas o coordenadas
import { distKm, type Punto } from './distancia.ts';
import { norm } from './texto.ts';

/** Punto de partida elegido por el usuario */
export interface Ubicacion extends Punto {
  nombre: string;
  origen: 'ciudad' | 'coordenadas' | 'gps';
}

export interface Ciudad extends Punto {
  /** Nombre */
  n: string;
  /** Comunidad autónoma */
  p: string;
}

/** Caja amplia que incluye la península, Baleares, Canarias, Ceuta y Melilla. */
const dentroDeEspana = (p: Punto): boolean => p.lat > 27 && p.lat < 44.5 && p.lng > -19 && p.lng < 5;

/**
 * Interpreta coordenadas escritas a mano.
 * Acepta «42.57, -0.55», «42.57 -0.55», «42,57 -0,55» y «42,57; -0,55».
 * Devuelve null si no son coordenadas y 'fuera' si caen fuera de España.
 */
export function parseCoords(texto: string): Punto | 'fuera' | null {
  const t = texto.trim();
  const m =
    /^(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/.exec(t) ??
    /^(-?\d{1,2}(?:,\d+)?)\s*[;\s]\s*(-?\d{1,3}(?:,\d+)?)$/.exec(t);
  if (!m) return null;
  const p = { lat: Number(m[1]!.replace(',', '.')), lng: Number(m[2]!.replace(',', '.')) };
  return dentroDeEspana(p) ? p : 'fuera';
}

/** Ciudades cuyo nombre empieza por el texto (primero) o lo contiene, sin distinguir tildes. */
export function buscarCiudades(texto: string, ciudades: readonly Ciudad[], max = 6): Ciudad[] {
  const q = norm(texto);
  if (q.length < 2) return [];
  const empiezan: Ciudad[] = [];
  const contienen: Ciudad[] = [];
  for (const c of ciudades) {
    const k = norm(c.n);
    if (k.startsWith(q)) empiezan.push(c);
    else if (k.includes(q)) contienen.push(c);
  }
  return [...empiezan, ...contienen].slice(0, max);
}

/** Ciudad conocida más cercana a un punto, si está a menos de maxKm (para decir «cerca de Zaragoza»). */
export function ciudadCercana(p: Punto, ciudades: readonly Ciudad[], maxKm = 60): Ciudad | null {
  let mejor: Ciudad | null = null;
  let dMejor = Infinity;
  for (const c of ciudades) {
    const d = distKm(p, c);
    if (d < dMejor) {
      dMejor = d;
      mejor = c;
    }
  }
  return dMejor <= maxKm ? mejor : null;
}

/** Mensaje para el usuario cuando la geolocalización del navegador falla. */
export function mensajeErrorGeo(codigo: number | null): string {
  if (codigo === null) return 'Tu navegador no permite compartir la ubicación. Escribe tu ciudad o unas coordenadas.';
  if (codigo === 1) return 'No se ha dado permiso para usar tu ubicación. Escribe tu ciudad o unas coordenadas.';
  return 'No hemos podido localizarte. Escribe tu ciudad o unas coordenadas.';
}

/**
 * Ubicación a partir del texto de «?desde=» (enlaces compartidos y formulario sin JavaScript):
 * unas coordenadas o el nombre de una ciudad conocida (la que coincide del todo o, si no, la primera sugerencia).
 */
export function resolverDesde(texto: string, ciudades: readonly Ciudad[]): Ubicacion | null {
  const c = parseCoords(texto);
  if (c === 'fuera') return null;
  if (c) return { ...c, nombre: `${c.lat.toFixed(4)}, ${c.lng.toFixed(4)}`, origen: 'coordenadas' };
  const q = norm(texto);
  const ciudad = ciudades.find((x) => norm(x.n) === q) ?? buscarCiudades(texto, ciudades, 1)[0];
  return ciudad ? { lat: ciudad.lat, lng: ciudad.lng, nombre: ciudad.n, origen: 'ciudad' } : null;
}
