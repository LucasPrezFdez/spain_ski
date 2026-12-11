// Estado de una estación para un día concreto, a partir del último parte y de las fechas de temporada.
// Se calcula con la fecha del visitante para que «Abierta hoy» no caduque en una web estática.
import type { Estacion } from './esquema.ts';
import { diasEntre, fmtD, inicioDia, parseD } from './formato.ts';

export type ClaveEstado = 'abierta' | 'pronto' | 'info' | 'cerrada';

export interface Estado {
  clave: ClaveEstado;
  texto: string;
  inicio: Date | null;
  fin: Date | null;
  /** Fecha del parte usado, si sigue vigente */
  parte: Date | null;
}

/**
 * Días durante los que se sigue mostrando un parte antes de volver a las fechas de temporada: vale el día en que se
 * publica y el siguiente. Más tiempo es arriesgado: una estación puede cerrar al día siguiente de abrir.
 */
export const DIAS_PARTE_VIGENTE = 1;

export type DatosEstado = Pick<Estacion, 'estado' | 'tipo' | 'estado_hoy' | 'estado_fecha'> & {
  temporada: Pick<Estacion['temporada'], 'inicio_previsto' | 'fin_previsto'>;
};

export function estadoDe(e: DatosEstado, hoy: Date = new Date()): Estado {
  const inicio = parseD(e.temporada.inicio_previsto);
  const fin = parseD(e.temporada.fin_previsto);
  const fechaParte = parseD(e.estado_fecha);
  const dia = inicioDia(hoy);
  const r = (clave: ClaveEstado, texto: string, parte: Date | null = null): Estado => ({
    clave,
    texto,
    inicio,
    fin,
    parte,
  });

  if (e.estado === 'cerrada') return r('cerrada', 'Cerrada esta temporada');
  if (e.estado === 'incierta') return r('cerrada', 'Temporada sin confirmar');
  if (fin && dia > fin) return r('cerrada', 'Temporada terminada');
  if (e.tipo === 'indoor') return r('info', 'Abierta todo el año');

  const abre = inicio && dia < inicio ? 'Abre el ' + fmtD(inicio, false) : null;
  const edad = fechaParte ? Math.max(0, diasEntre(fechaParte, dia)) : Infinity;
  if (e.estado_hoy && fechaParte && edad <= DIAS_PARTE_VIGENTE) {
    const delParte = ` (parte del ${fmtD(fechaParte, false)})`;
    if (e.estado_hoy === 'abierta') return r('abierta', edad === 0 ? 'Abierta hoy' : 'Abierta' + delParte, fechaParte);
    if (e.estado_hoy === 'cerrada') return r('pronto', edad === 0 ? 'Cerrada hoy' : 'Cerrada' + delParte, fechaParte);
    return r('pronto', abre ?? (edad === 0 ? 'Sin abrir aún' : 'Sin abrir' + delParte), fechaParte);
  }
  if (abre) return r('pronto', abre);
  if (inicio) return r('info', 'En temporada desde el ' + fmtD(inicio, false));
  return r('info', 'Sin parte de hoy');
}

export const abiertaHoy = (e: DatosEstado, hoy: Date = new Date()): boolean => estadoDe(e, hoy).clave === 'abierta';
