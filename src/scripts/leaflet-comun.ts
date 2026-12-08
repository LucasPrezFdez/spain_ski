// Piezas comunes de los mapas Leaflet del sitio (estación y España)
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import '../styles/mapa.css';
import type { Capa } from '../lib/capas.ts';

export { L };

export const esc = (s: string): string =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function capaTeselas(c: Capa): L.TileLayer {
  return L.tileLayer(c.url, {
    attribution: c.atribucion,
    maxNativeZoom: c.maxNativo,
    maxZoom: 18,
    subdomains: c.subdominios ?? 'abc',
  });
}

/** Mapa con los ajustes del sitio: la rueda solo acerca después de pulsar en el mapa, para no atrapar el scroll */
export function crearMapa(caja: HTMLElement, opciones: L.MapOptions = {}): L.Map {
  const mapa = L.map(caja, { scrollWheelZoom: false, zoomSnap: 0.25, ...opciones });
  mapa.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
  const activarRueda = () => mapa.scrollWheelZoom.enable();
  mapa.once('click', activarRueda);
  mapa.once('focus', activarRueda);
  return mapa;
}

const CLAVE_CAPA = 'esqui-es:capa';
/** Recuerda la capa de fondo elegida entre visitas */
export function capaGuardada(nombres: string[], porDefecto: string): string {
  try {
    const c = localStorage.getItem(CLAVE_CAPA);
    if (c && nombres.includes(c)) return c;
  } catch {
    /* almacenamiento bloqueado */
  }
  return porDefecto;
}
export function guardarCapa(nombre: string): void {
  try {
    localStorage.setItem(CLAVE_CAPA, nombre);
  } catch {
    /* almacenamiento bloqueado */
  }
}
