// Única fuente de verdad de la dificultad de las pistas y de los tipos de remonte.
// La usan el CSS (variables --dif-*), el sprite de iconos, Leaflet y el visor 3D.

export type Dificultad =
  'verde' | 'azul' | 'roja' | 'negra' | 'itinerario' | 'nordica' | 'snowpark' | 'trineo' | 'sin-dato';

/** Forma asociada a cada dificultad, para que no se distinga solo por el color. */
export type Forma =
  'circulo' | 'cuadrado' | 'rombo' | 'doble-rombo' | 'triangulo' | 'pildora' | 'estrella' | 'cuadrado-discontinuo';

export interface InfoDificultad {
  /** Color de la pista en mapas e iconos (contraste ≥ 3:1 sobre blanco) */
  color: string;
  /** Color para texto sobre fondo claro (contraste ≥ 4,5:1) */
  colorTexto: string;
  /** Color para texto sobre fondo oscuro (contraste ≥ 4,5:1) */
  textoOscuro: string;
  forma: Forma;
  nombre: string;
  plural: string;
  orden: number;
  /** Trazo discontinuo en mapas (itinerarios y circuitos nórdicos) */
  discontinua: boolean;
}

export const DIFICULTADES: Record<Dificultad, InfoDificultad> = {
  verde: {
    color: '#1f9d55',
    colorTexto: '#157a41',
    textoOscuro: '#6ee7a0',
    forma: 'circulo',
    nombre: 'Verde',
    plural: 'Verdes',
    orden: 1,
    discontinua: false,
  },
  azul: {
    color: '#1f6fe0',
    colorTexto: '#1f6fe0',
    textoOscuro: '#8db4ff',
    forma: 'cuadrado',
    nombre: 'Azul',
    plural: 'Azules',
    orden: 2,
    discontinua: false,
  },
  roja: {
    color: '#e0322b',
    colorTexto: '#c62a22',
    textoOscuro: '#ff8a80',
    forma: 'rombo',
    nombre: 'Roja',
    plural: 'Rojas',
    orden: 3,
    discontinua: false,
  },
  negra: {
    color: '#111111',
    colorTexto: '#111111',
    textoOscuro: '#e9f0fa',
    forma: 'doble-rombo',
    nombre: 'Negra',
    plural: 'Negras',
    orden: 4,
    discontinua: false,
  },
  itinerario: {
    color: '#d97706',
    colorTexto: '#b45309',
    textoOscuro: '#f6ad55',
    forma: 'triangulo',
    nombre: 'Itinerario',
    plural: 'Itinerarios',
    orden: 5,
    discontinua: true,
  },
  nordica: {
    color: '#08878a',
    colorTexto: '#0b6e70',
    textoOscuro: '#4fd1d1',
    forma: 'pildora',
    nombre: 'Circuito nórdico',
    plural: 'Circuitos nórdicos',
    orden: 6,
    discontinua: true,
  },
  snowpark: {
    color: '#c2410c',
    colorTexto: '#c2410c',
    textoOscuro: '#fb923c',
    forma: 'estrella',
    nombre: 'Snowpark',
    plural: 'Snowparks',
    orden: 7,
    discontinua: false,
  },
  trineo: {
    color: '#8b5a2b',
    colorTexto: '#8b5a2b',
    textoOscuro: '#d6a77a',
    forma: 'cuadrado-discontinuo',
    nombre: 'Zona de trineo',
    plural: 'Zonas de trineo',
    orden: 8,
    discontinua: false,
  },
  'sin-dato': {
    color: '#7b8794',
    colorTexto: '#5b6675',
    textoOscuro: '#a7b6cc',
    forma: 'cuadrado-discontinuo',
    nombre: 'Sin clasificar',
    plural: 'Sin clasificar',
    orden: 9,
    discontinua: false,
  },
};

export const esDificultad = (d: string): d is Dificultad => d in DIFICULTADES;

/** Dificultades en su orden habitual (verde → sin clasificar). */
export const ORDEN_DIFICULTADES = (Object.keys(DIFICULTADES) as Dificultad[]).sort(
  (a, b) => DIFICULTADES[a].orden - DIFICULTADES[b].orden,
);

/** Tipos de remonte de OpenStreetMap (aerialway=*) con su nombre en español. */
export const REMONTES = {
  cable_car: 'Teleférico',
  gondola: 'Telecabina',
  mixed_lift: 'Telemix',
  chair_lift: 'Telesilla',
  drag_lift: 'Telesquí',
  't-bar': 'Telesquí de ancla',
  'j-bar': 'Telesquí',
  platter: 'Telesquí de plato',
  rope_tow: 'Telecuerda',
  magic_carpet: 'Cinta transportadora',
} as const satisfies Record<string, string>;

export type TipoRemonte = keyof typeof REMONTES;

export const nombreRemonte = (t: string): string => (t in REMONTES ? REMONTES[t as TipoRemonte] : 'Remonte');

/** Color de los cables de remonte en los mapas (se dibujan punteados para no confundirlos con pistas negras). */
export const COLOR_REMONTE = '#1b2433';
export const COLOR_REMONTE_OSCURO = '#c8d3e3';

/**
 * Variables CSS generadas a partir de esta tabla, para no repetir colores en las hojas de estilo:
 * --dif-<id> (trazo y forma) y --dif-<id>-texto (texto, con variante para el tema oscuro).
 */
export function cssDificultades(): string {
  const variables = Object.entries(DIFICULTADES).map(
    ([id, d]) => `--dif-${id}:${d.color};--dif-${id}-texto:light-dark(${d.colorTexto},${d.textoOscuro});`,
  );
  return `:root{${variables.join('')}--remonte:light-dark(${COLOR_REMONTE},${COLOR_REMONTE_OSCURO});}`;
}
