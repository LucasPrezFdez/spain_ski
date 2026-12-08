// Precio de referencia del forfait y reglas para comparar estaciones
import type { Estacion, LineaPrecio } from './esquema.ts';
import { norm } from './texto.ts';

/** Temporada cuyas tarifas oficiales entran en las comparativas. */
export const TEMPORADA = '2026-27';

const EXCLUYE =
  /(medio|media|tarde|manana|2 dias|3 dias|4 dias|5 dias|6 dias|7 dias|dias|temporada completa|de temporada|nocturn|\bnoche\b|\+|alp 2500|pirineu365|ripolles|combinad|conjunt|flexi|tarjeta|soporte|senior|infantil|nino|nina|joven|junior|menor|debutante|principiante|peaton|familia|grupo|club|federad|estudiante|discapac|veteran|jubilad|bono|pack|abono|semana|tramo|zona baja|telesilla|teleferico|telecabina|\b[2-9]\s?d\b|horas?\b)/;

/**
 * Forfait de adulto de un día con tarifa general: entre las líneas candidatas, la más cara
 * (la de taquilla en temporada alta suele ser la que se compara entre estaciones).
 */
export function forfaitRef(forfait: readonly LineaPrecio[]): { precio: number; concepto: string } | null {
  const conPrecio = forfait.filter((l): l is LineaPrecio & { precio: number } => l.precio != null && l.precio > 0);
  const adulto = conPrecio.filter((l) => {
    const c = norm(l.concepto);
    return /adult|general/.test(c) && !EXCLUYE.test(c);
  });
  const dia = adulto.filter((l) => /(1 dia|un dia|dia|jornada|diario)/.test(norm(l.concepto)));
  const candidatas = dia.length ? dia : adulto;
  if (!candidatas.length) return null;
  const mejor = candidatas.reduce((a, b) => (b.precio > a.precio ? b : a));
  return { precio: mejor.precio, concepto: mejor.concepto };
}

/** Solo entran en comparativas los precios oficiales de esta temporada de estaciones en funcionamiento. */
export const comparable = (e: Pick<Estacion, 'estado' | 'precios' | 'forfait_ref'>): boolean =>
  e.estado === 'operativa' && e.precios.temporada === TEMPORADA && e.forfait_ref != null;
