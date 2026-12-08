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
