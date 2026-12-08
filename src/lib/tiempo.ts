// Previsión del tiempo de Open-Meteo (datos CC BY 4.0): códigos WMO en palabras y lectura de la respuesta.
// La pide el navegador al llegar a la sección, con las coordenadas y cotas de la estación (nunca las del usuario).

export type Cielo = 'sol' | 'nubes' | 'cubierto' | 'niebla' | 'lluvia' | 'nieve' | 'tormenta';

const CODIGOS: Record<number, [string, Cielo]> = {
  0: ['Despejado', 'sol'],
  1: ['Casi despejado', 'sol'],
  2: ['Nubes y claros', 'nubes'],
  3: ['Cubierto', 'cubierto'],
  45: ['Niebla', 'niebla'],
  48: ['Niebla con escarcha', 'niebla'],
  51: ['Llovizna débil', 'lluvia'],
  53: ['Llovizna', 'lluvia'],
  55: ['Llovizna intensa', 'lluvia'],
  56: ['Llovizna helada', 'lluvia'],
  57: ['Llovizna helada', 'lluvia'],
  61: ['Lluvia débil', 'lluvia'],
  63: ['Lluvia', 'lluvia'],
  65: ['Lluvia fuerte', 'lluvia'],
  66: ['Lluvia helada', 'lluvia'],
  67: ['Lluvia helada fuerte', 'lluvia'],
  71: ['Nieve débil', 'nieve'],
  73: ['Nieve', 'nieve'],
  75: ['Nieve fuerte', 'nieve'],
  77: ['Cinarra', 'nieve'],
  80: ['Chubascos débiles', 'lluvia'],
  81: ['Chubascos', 'lluvia'],
  82: ['Chubascos fuertes', 'lluvia'],
  85: ['Chubascos de nieve', 'nieve'],
  86: ['Chubascos de nieve fuertes', 'nieve'],
  95: ['Tormenta', 'tormenta'],
  96: ['Tormenta con granizo', 'tormenta'],
  99: ['Tormenta con granizo', 'tormenta'],
};

export const cielo = (codigo: number): { texto: string; tipo: Cielo } => {
  const c = CODIGOS[codigo] ?? ['Sin datos', 'cubierto'];
  return { texto: c[0], tipo: c[1] };
};

export interface DiaTiempo {
  fecha: string;
  codigo: number;
  max: number;
  min: number;
  /** Nieve nueva en cm */
  nieve: number;
  /** Viento máximo en km/h */
  viento: number;
}

export interface Prevision {
  cima: DiaTiempo[];
  base: DiaTiempo[] | null;
}

const VARIABLES = 'weather_code,temperature_2m_max,temperature_2m_min,snowfall_sum,wind_speed_10m_max';

/** Dirección de la consulta: la cima y, si se sabe, la base (Open-Meteo corrige la temperatura con la cota) */
export function urlPrevision(lat: number, lng: number, cima: number, base: number | null, dias = 5): string {
  const n = base != null ? 2 : 1;
  const rep = (v: number) => Array(n).fill(v).join(',');
  const p = new URLSearchParams({
    latitude: rep(lat),
    longitude: rep(lng),
    elevation: base != null ? `${cima},${base}` : String(cima),
    daily: VARIABLES,
    timezone: 'Europe/Madrid',
    forecast_days: String(dias),
  });
  return `https://api.open-meteo.com/v1/forecast?${p}`;
}

interface RespuestaDiaria {
  daily: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    snowfall_sum: number[];
    wind_speed_10m_max: number[];
  };
}

const dias = (r: RespuestaDiaria): DiaTiempo[] =>
  r.daily.time.map((fecha, i) => ({
    fecha,
    codigo: r.daily.weather_code[i] ?? -1,
    max: r.daily.temperature_2m_max[i] ?? NaN,
    min: r.daily.temperature_2m_min[i] ?? NaN,
    nieve: r.daily.snowfall_sum[i] ?? 0,
    viento: r.daily.wind_speed_10m_max[i] ?? NaN,
  }));

/** Respuesta de Open-Meteo (un objeto con una cota, una lista con varias) a días de cima y base */
export function leerPrevision(json: unknown): Prevision {
  const lista = (Array.isArray(json) ? json : [json]) as RespuestaDiaria[];
  if (!lista[0]?.daily?.time) throw new Error('Respuesta sin datos diarios');
  return { cima: dias(lista[0]), base: lista[1] ? dias(lista[1]) : null };
}
