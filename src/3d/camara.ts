// Posición de la cámara en coordenadas esféricas alrededor del punto al que mira (z hacia arriba):
// `rumbo` es hacia dónde mira la cámara (grados desde el norte, en el sentido de las agujas del reloj) e
// `inclinacion` los grados sobre el horizonte.
import { Vector3, type PerspectiveCamera } from 'three';

export interface Encuadre {
  objetivo: Vector3;
  distancia: number;
  rumbo: number;
  inclinacion: number;
}

const RAD = Math.PI / 180;

export function posicionDe(e: Encuadre): Vector3 {
  const r = e.rumbo * RAD,
    i = e.inclinacion * RAD;
  const horizontal = e.distancia * Math.cos(i);
  // La cámara está detrás del objetivo, en sentido contrario al rumbo
  return new Vector3(
    e.objetivo.x - Math.sin(r) * horizontal,
    e.objetivo.y - Math.cos(r) * horizontal,
    e.objetivo.z + e.distancia * Math.sin(i),
  );
}

export function encuadreDe(camara: PerspectiveCamera, objetivo: Vector3): Encuadre {
  const d = camara.position.clone().sub(objetivo);
  const distancia = d.length();
  const horizontal = Math.hypot(d.x, d.y);
  return {
    objetivo: objetivo.clone(),
    distancia,
    rumbo: (((Math.atan2(-d.x, -d.y) / RAD) % 360) + 360) % 360,
    inclinacion: Math.atan2(d.z, horizontal) / RAD,
  };
}

/** Diferencia de ángulos por el camino más corto. */
export const difAngulo = (a: number, b: number): number => ((((b - a) % 360) + 540) % 360) - 180;

export function interpolar(a: Encuadre, b: Encuadre, t: number): Encuadre {
  return {
    objetivo: a.objetivo.clone().lerp(b.objetivo, t),
    // La distancia en escala logarítmica: el acercamiento se ve uniforme
    distancia: Math.exp(Math.log(a.distancia) + (Math.log(b.distancia) - Math.log(a.distancia)) * t),
    rumbo: a.rumbo + difAngulo(a.rumbo, b.rumbo) * t,
    inclinacion: a.inclinacion + (b.inclinacion - a.inclinacion) * t,
  };
}

/** Metros que ocupa un píxel CSS a la distancia del objetivo. */
export function metrosPorPixel(camara: PerspectiveCamera, distancia: number, altoPx: number): number {
  return (2 * distancia * Math.tan((camara.fov * RAD) / 2)) / altoPx;
}

/** Longitud redonda para la barra de escala que quepa en `maxPx`. */
export function escalaRedonda(mpp: number, maxPx = 110): { metros: number; px: number; texto: string } {
  const opciones = [20, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000];
  let metros = opciones[0]!;
  for (const o of opciones) if (o / mpp <= maxPx) metros = o;
  return {
    metros,
    px: Math.round(metros / mpp),
    texto: metros >= 1000 ? `${String(metros / 1000).replace('.', ',')} km` : `${metros} m`,
  };
}
