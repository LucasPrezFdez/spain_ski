// La ubicación elegida en el buscador se recuerda 30 días en este navegador (nunca sale de él).
import type { Ubicacion } from './buscador-ubicacion.ts';

const CLAVE = 'esqui-es:ubicacion';
const CADUCA_MS = 30 * 24 * 3600 * 1000;

export function leerUbicacion(): Ubicacion | null {
  try {
    const u = JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as (Ubicacion & { t: number }) | null;
    if (!u || typeof u.lat !== 'number' || typeof u.lng !== 'number') return null;
    if (Date.now() - u.t > CADUCA_MS) {
      localStorage.removeItem(CLAVE);
      return null;
    }
    return { lat: u.lat, lng: u.lng, nombre: u.nombre, origen: u.origen };
  } catch {
    return null;
  }
}

export function guardarUbicacion(u: Ubicacion): void {
  try {
    localStorage.setItem(CLAVE, JSON.stringify({ ...u, t: Date.now() }));
  } catch {
    /* almacenamiento bloqueado */
  }
}

export function olvidarUbicacion(): void {
  try {
    localStorage.removeItem(CLAVE);
  } catch {
    /* almacenamiento bloqueado */
  }
}
