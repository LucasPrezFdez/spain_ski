// Perfil de sierra hecho con las estaciones reales: cada una es una cumbre en su longitud (de oeste a este)
// con su cota máxima por altura. La silueta es la envolvente de sus laderas, con aristas quebradas
// (ruido determinista: el dibujo es siempre el mismo).

export interface Cumbre {
  id: string;
  nombre: string;
  lng: number;
  cota: number;
}

export interface OpcionesPerfil {
  ancho?: number;
  alto?: number;
  /** Cota del pie del dibujo y del techo, en metros */
  cotaBase?: number;
  cotaTecho?: number;
  /** Metros que baja la ladera por cada unidad de ancho */
  pendiente?: number;
  /** Semilla del ruido (otra semilla, otra sierra) */
  semilla?: number;
  /** Desplaza las cumbres en metros (para una sierra de fondo más alta o más baja) */
  realce?: number;
  /** Desplaza las cumbres en horizontal, en unidades de ancho (la sierra de fondo no calca la de delante) */
  corrimiento?: number;
}

/** Generador pseudoaleatorio con semilla (mulberry32) */
function azar(semilla: number): () => number {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ruido de valores con interpolación lineal: da quiebros en ángulo, como una arista de roca */
function ruido(ancho: number, paso: number, semilla: number): (x: number) => number {
  const r = azar(semilla);
  const v = Array.from({ length: Math.ceil(ancho / paso) + 2 }, () => r() * 2 - 1);
  return (x) => {
    const i = Math.floor(x / paso);
    const t = x / paso - i;
    return v[i]! * (1 - t) + v[i + 1]! * t;
  };
}

export function perfilSierra(
  cumbres: readonly Cumbre[],
  {
    ancho = 1200,
    alto = 140,
    cotaBase = 700,
    cotaTecho = 3400,
    pendiente = 15,
    semilla = 7,
    realce = 0,
    corrimiento = 0,
  }: OpcionesPerfil = {},
): { silueta: string; cumbres: (Cumbre & { x: number; y: number })[] } {
  const lngs = cumbres.map((c) => c.lng);
  const min = Math.min(...lngs);
  const max = Math.max(...lngs);
  // Con pocas estaciones, las cumbres se agrupan hacia el centro en vez de irse a los bordes
  const margen = ancho * (cumbres.length < 4 ? 0.25 : 0.05);
  // Una sola estación va en el centro
  const xDe = (lng: number) => (max === min ? ancho / 2 : margen + ((lng - min) / (max - min)) * (ancho - 2 * margen));
  const yDe = (cota: number) => alto - ((cota - cotaBase) / (cotaTecho - cotaBase)) * alto;
  const pos = cumbres.map((c) => ({ ...c, x: xDe(c.lng) + corrimiento, y: yDe(c.cota + realce) }));

  const lomas = ruido(ancho, 70, semilla);
  const roca = ruido(ancho, 9, semilla + 1);
  const grano = ruido(ancho, 3, semilla + 2);
  const puntos: string[] = [];
  for (let x = 0; x <= ancho; x += 1.5) {
    // Fondo: lomas bajas que unen las sierras
    let cota = cotaBase + 350 + 250 * lomas(x);
    for (const c of pos) {
      const ladera = c.cota + realce - Math.abs(x - c.x) * pendiente;
      if (ladera > cota) cota = ladera;
    }
    cota += 70 * roca(x) + 22 * grano(x);
    const y = Math.max(0, Math.min(alto, yDe(cota)));
    puntos.push(`${Math.round(x * 10) / 10},${Math.round(y * 10) / 10}`);
  }
  return { silueta: `M0,${alto} L${puntos.join(' L')} L${ancho},${alto} Z`, cumbres: pos };
}
