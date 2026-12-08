// Línea de temporada: posición de fechas en el invierno (de noviembre a mayo) como porcentaje
import { parseD } from './formato.ts';

const MESES = ['nov', 'dic', 'ene', 'feb', 'mar', 'abr', 'may'] as const;

export interface LineaTemporada {
  /** Año del 1 de noviembre con que empieza el invierno */
  ano: number;
  meses: { nombre: string; desde: number; ancho: number }[];
  /** Tramo de la temporada, en % (null si no hay fechas) */
  inicio: number | null;
  fin: number | null;
}

/** Invierno al que pertenece una fecha: de noviembre a octubre siguiente se cuenta desde noviembre */
export const anoInvierno = (d: Date): number => (d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1);

/** Posición de una fecha entre el 1 de noviembre y el 1 de junio del invierno, en % (recortada a 0–100) */
export function posicion(d: Date, ano: number): number {
  const a = new Date(ano, 10, 1).getTime();
  const b = new Date(ano + 1, 5, 1).getTime();
  return Math.min(100, Math.max(0, ((d.getTime() - a) / (b - a)) * 100));
}

export function lineaTemporada(inicioISO: string | null, finISO: string | null, hoy: Date): LineaTemporada {
  const inicio = parseD(inicioISO);
  const fin = parseD(finISO);
  const ano = anoInvierno(inicio ?? fin ?? hoy);
  const meses = MESES.map((nombre, i) => {
    const desde = posicion(new Date(ano, 10 + i, 1), ano);
    const hasta = posicion(new Date(ano, 11 + i, 1), ano);
    return { nombre, desde, ancho: hasta - desde };
  });
  return { ano, meses, inicio: inicio ? posicion(inicio, ano) : null, fin: fin ? posicion(fin, ano) : null };
}
