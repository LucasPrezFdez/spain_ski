// Gama de calidad según el equipo: la baja usa la malla a la mitad, la lámina pequeña, menos árboles y menos
// píxeles. Sin dependencias de three.js: lo usa el arranque antes de cargar el visor.
import type { Gama } from './tipos.ts';

export interface Ajustes {
  gama: Gama;
  /** Paso de la malla del terreno (1 = todos los nodos) */
  paso: number;
  maxArboles: number;
  maxPixeles: number;
  /** Pide la lámina grande al acercarse */
  laminaGrande: boolean;
}

export function ajustesDe(gama: Gama): Ajustes {
  return gama === 'baja'
    ? { gama, paso: 2, maxArboles: 4000, maxPixeles: 1.5, laminaGrande: false }
    : { gama, paso: 1, maxArboles: Infinity, maxPixeles: 2, laminaGrande: true };
}

export function elegirGama(parametro: string | null): Gama {
  if (parametro === 'alta' || parametro === 'baja') return parametro;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const pocaMemoria = nav.deviceMemory != null && nav.deviceMemory <= 4;
  const pocosNucleos = (nav.hardwareConcurrency ?? 8) <= 4;
  const movil = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 800;
  return pocaMemoria || pocosNucleos || movil ? 'baja' : 'alta';
}

export function hayWebGL2(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}
