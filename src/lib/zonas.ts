// Zonas (cordilleras) en las que se agrupan las estaciones. La pista cubierta no forma zona.
import { slug } from './texto.ts';

export interface Zona {
  nombre: string;
  slug: string;
}

export function zonaDe(cordillera: string): Zona | null {
  if (!cordillera || cordillera === 'Pista cubierta') return null;
  return { nombre: cordillera, slug: slug(cordillera) };
}

/** Zonas presentes en una lista de estaciones, de más a menos estaciones */
export function zonas(estaciones: readonly { cordillera: string }[]): (Zona & { estaciones: number })[] {
  const cuenta = new Map<string, number>();
  for (const e of estaciones) if (zonaDe(e.cordillera)) cuenta.set(e.cordillera, (cuenta.get(e.cordillera) ?? 0) + 1);
  return [...cuenta]
    .map(([nombre, n]) => ({ ...zonaDe(nombre)!, estaciones: n }))
    .sort((a, b) => b.estaciones - a.estaciones || a.nombre.localeCompare(b.nombre, 'es'));
}

const CON_ARTICULO: Record<string, string> = {
  Pirineo: 'del Pirineo',
  'Cordillera Cantábrica': 'de la Cordillera Cantábrica',
  'Sistema Central': 'del Sistema Central',
  'Sistema Ibérico': 'del Sistema Ibérico',
  'Macizo Galaico': 'del Macizo Galaico',
};

/** «del Pirineo», «de la Cordillera Cantábrica», «de Sierra Nevada» */
export const deZona = (nombre: string): string => CON_ARTICULO[nombre] ?? `de ${nombre}`;

/** «Huesca, Lleida y Girona», de más a menos estaciones */
export function provinciasDe(estaciones: readonly { provincia: string }[]): string {
  const cuenta = new Map<string, number>();
  for (const e of estaciones) cuenta.set(e.provincia, (cuenta.get(e.provincia) ?? 0) + 1);
  const orden = [...cuenta].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es')).map(([p]) => p);
  return new Intl.ListFormat('es', { type: 'conjunction' }).format(orden);
}
