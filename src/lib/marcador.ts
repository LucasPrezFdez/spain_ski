// HTML de los marcadores del mapa de España (Leaflet divIcon). Los estilos están en src/styles/mapa.css.
// Un cuadro del color del estado, como en el panel de remontes: más grande si la estación está abierta hoy,
// vacío si está cerrada. El nombre aparece al pasar por encima, al seleccionarla o al acercar el mapa.
import type { ClaveEstado } from './estado.ts';

export type TipoEstacion = 'alpina' | 'nordica' | 'indoor';

const escapar = (s: string): string =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export interface OpcionesMarcador {
  clave: ClaveEstado;
  tipo: TipoEstacion;
  activo?: boolean;
  /** Nombre visible al pasar el ratón, al seleccionarla o con el mapa cerca */
  nombre?: string;
}

export function htmlMarcador({ clave, tipo, activo = false, nombre }: OpcionesMarcador): string {
  return (
    `<span class="marcador" data-clave="${clave}" data-tipo="${tipo}"${activo ? ' data-activo' : ''}>` +
    `<span class="marcador-cuadro"></span>` +
    (nombre ? `<span class="marcador-nombre">${escapar(nombre)}</span>` : '') +
    `</span>`
  );
}

/** Punto azul «Tú», para la ubicación del usuario. */
export function htmlMarcadorUsuario(): string {
  return '<span class="marcador-tu"><span class="marcador-tu-punto"></span><span class="marcador-tu-texto">Tú</span></span>';
}

/** Caja del marcador (en píxeles), para L.divIcon: el cuadro va centrado en el punto. */
export const TAMANO_MARCADOR = { ancho: 22, alto: 22, anclaX: 11, anclaY: 11 } as const;
