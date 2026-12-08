// HTML de los marcadores del mapa de España (Leaflet divIcon). Los estilos están en src/styles/mapa.css.
import type { ClaveEstado } from './estado.ts';

export type TipoEstacion = 'alpina' | 'nordica' | 'indoor';

/** Pictograma blanco dentro del marcador según el tipo de estación. */
const PICTOS: Record<TipoEstacion, string> = {
  // Dos cumbres
  alpina: '<path d="M3 18 9.5 7l3.6 6 2.4-3.8L21 18z"/>',
  // Huella de esquí de fondo: dos trazos paralelos
  nordica: '<path d="M6 19 13 5M11 19 18 5" stroke="#fff" stroke-width="2.6" stroke-linecap="round" fill="none"/>',
  // Nave cubierta
  indoor: '<path d="M3 19V11l9-6 9 6v8z"/>',
};

const escapar = (s: string): string =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export interface OpcionesMarcador {
  clave: ClaveEstado;
  tipo: TipoEstacion;
  activo?: boolean;
  /** Nombre visible al pasar el ratón o al enfocar (Leaflet pone el texto alternativo aparte) */
  nombre?: string;
}

/** Chincheta del color del estado con el pictograma del tipo de estación. */
export function htmlMarcador({ clave, tipo, activo = false, nombre }: OpcionesMarcador): string {
  return (
    `<span class="marcador" data-clave="${clave}" data-tipo="${tipo}"${activo ? ' data-activo' : ''}>` +
    `<span class="marcador-pin"></span>` +
    `<svg class="marcador-picto" viewBox="0 0 24 24" aria-hidden="true" fill="#fff">${PICTOS[tipo]}</svg>` +
    (nombre ? `<span class="marcador-nombre">${escapar(nombre)}</span>` : '') +
    `<span class="marcador-sombra"></span></span>`
  );
}

/** Punto azul «Tú» con su halo, para la ubicación del usuario. */
export function htmlMarcadorUsuario(): string {
  return '<span class="marcador-tu"><span class="marcador-tu-halo"></span><span class="marcador-tu-punto"></span><span class="marcador-tu-texto">Tú</span></span>';
}

/** Tamaño y ancla de la chincheta (en píxeles), para L.divIcon. */
export const TAMANO_MARCADOR = { ancho: 30, alto: 38, anclaX: 15, anclaY: 37 } as const;
