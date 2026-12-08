// Formato de números, precios, distancias y fechas en español de España

const nf = new Intl.NumberFormat('es-ES');
const nf1 = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });

/** Número con separadores españoles; «–» si no hay dato. */
export const fmtN = (n: number | null | undefined): string => (n == null || Number.isNaN(n) ? '–' : nf.format(n));

/** Precio en euros: sin decimales si es exacto («49 €»), con dos si tiene céntimos («55,10 €»). */
export function fmtE(n: number | null | undefined): string {
  if (n == null || Number.isNaN(+n)) return 'Consultar';
  const conCentimos = Math.round(n * 100) % 100 !== 0;
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: conCentimos ? 2 : 0,
    maximumFractionDigits: conCentimos ? 2 : 0,
  }).format(n);
}

/** Distancia legible: un decimal por debajo de 10 km («7,7 km»), entero por encima («130 km»). */
export function fmtKm(km: number | null | undefined): string {
  if (km == null || Number.isNaN(km)) return '–';
  return nf1.format(km < 10 ? Math.round(km * 10) / 10 : Math.round(km)) + ' km';
}

/** «2026-12-08» → fecha local a medianoche; null si no es una fecha ISO. */
export function parseD(s: string | null | undefined): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s ?? '');
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

/** «8 dic 2026» o, sin año, «8 dic». */
export function fmtD(d: Date | null | undefined, conAno = true): string {
  if (!d) return 'Sin fecha';
  return d.toLocaleDateString(
    'es-ES',
    conAno ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' },
  );
}

/** Fecha local a medianoche (para comparar días sin horas). */
export const inicioDia = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Días completos entre dos fechas (b − a), ignorando la hora. */
export const diasEntre = (a: Date, b: Date): number =>
  Math.round((inicioDia(b).getTime() - inicioDia(a).getTime()) / 86_400_000);

/** «4 de diciembre de 2026» o, sin año, «4 de diciembre». */
export function fmtDLargo(d: Date | null | undefined, conAno = true): string {
  if (!d) return 'Sin fecha';
  return d.toLocaleDateString(
    'es-ES',
    conAno ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'long' },
  );
}

/** Horas sin cero inicial («09:00–16:45» → «9:00–16:45»), como se escriben en español */
export const fmtHoras = (s: string): string => s.replace(/(^|[^\d])0(\d):/g, '$1$2:');

/** Teléfono español legible: «+34 974 373 194» → «974 373 194» */
export const fmtTelefono = (t: string): string => t.replace(/^\+34\s*/, '');

/** Km de pistas o circuitos: un decimal como mucho («30,38» → «30,4»), sin decimales desde 100 km */
export const fmtKmPistas = (km: number): string => fmtN(km >= 100 ? Math.round(km) : Math.round(km * 10) / 10);

/** Localidad sin la aclaración entre paréntesis: «Brañavieja (Hermandad de Campoo de Suso)» → «Brañavieja» */
export const lugarCorto = (localidad: string): string => localidad.replace(/\s*\([^)]*\)/g, '').trim();
