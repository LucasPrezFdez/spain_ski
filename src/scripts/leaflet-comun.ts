// Piezas comunes de los mapas Leaflet del sitio (estación y España)
import L from 'leaflet';
import type { Capa } from '../lib/capas.ts';
import hojaMapa from '../styles/mapa-leaflet.css?url';

// La hoja del mapa llega con el mapa y no en el <head> de la página, donde frenaba el primer pintado.
// El módulo no termina de cargar hasta tenerla, así que el mapa nunca se dibuja sin estilos.
await new Promise<void>((lista) => {
  const enlace = document.createElement('link');
  enlace.rel = 'stylesheet';
  enlace.href = hojaMapa;
  enlace.onload = enlace.onerror = () => lista();
  document.head.append(enlace);
});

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
