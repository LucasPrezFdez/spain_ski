// Piezas puras del visor 3D: cámara, consultas sobre el relieve, malla, líneas pegadas al suelo, cables y fichas
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { difAngulo, encuadreDe, escalaRedonda, interpolar, posicionDe } from '../src/3d/camara.ts';
import { muestrear } from '../src/3d/encuadre.ts';
import { ALZADO, drapear } from '../src/3d/pistas.ts';
import { altura, nodos, visible } from '../src/3d/relieve.ts';
import { cable } from '../src/3d/remontes.ts';
import { alturaMalla } from '../src/3d/terreno.ts';
import { fichaPista, fichaRemonte } from '../src/3d/textos.ts';
import type { Relieve } from '../src/3d/tipos.ts';
import { PerspectiveCamera } from 'three';

/** Rejilla de 5 × 5 nodos cada 10 m: un plano inclinado hacia el norte (z = 1000 + y) con una cresta en y = 20. */
function rejilla(cresta = 0): Relieve {
  const nx = 5,
    ny = 5;
  const datos = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) datos[j * nx + i] = 1000 + j * 10 + (j === 2 ? cresta : 0);
  return { x0: 0, y0: 0, celda: 10, nx, ny, datos };
}

describe('cámara', () => {
  it('posicionDe y encuadreDe son inversas', () => {
    const e = { objetivo: new Vector3(100, 200, 1500), distancia: 3000, rumbo: 222, inclinacion: 34 };
    const camara = new PerspectiveCamera();
    camara.position.copy(posicionDe(e));
    const vuelta = encuadreDe(camara, e.objetivo);
    expect(vuelta.distancia).toBeCloseTo(3000, 6);
    expect(vuelta.rumbo).toBeCloseTo(222, 6);
    expect(vuelta.inclinacion).toBeCloseTo(34, 6);
  });
  it('con rumbo norte la cámara queda al sur del objetivo', () => {
    const p = posicionDe({ objetivo: new Vector3(0, 0, 0), distancia: 100, rumbo: 0, inclinacion: 0 });
    expect(p.x).toBeCloseTo(0);
    expect(p.y).toBeCloseTo(-100);
  });
  it('gira por el camino corto', () => {
    expect(difAngulo(350, 10)).toBe(20);
    expect(difAngulo(10, 350)).toBe(-20);
    const medio = interpolar(
      { objetivo: new Vector3(), distancia: 100, rumbo: 350, inclinacion: 30 },
      { objetivo: new Vector3(), distancia: 400, rumbo: 10, inclinacion: 50 },
      0.5,
    );
    expect(medio.rumbo).toBeCloseTo(360);
    expect(medio.distancia).toBeCloseTo(200); // media geométrica
    expect(medio.inclinacion).toBeCloseTo(40);
  });
  it('la barra de escala usa longitudes redondas', () => {
    expect(escalaRedonda(10)).toEqual({ metros: 1000, px: 100, texto: '1 km' });
    expect(escalaRedonda(2)).toEqual({ metros: 200, px: 100, texto: '200 m' });
    expect(escalaRedonda(25).texto).toBe('2,5 km');
  });
});

describe('relieve', () => {
  it('interpola entre nodos y se queda en el borde fuera de la rejilla', () => {
    const r = rejilla();
    expect(altura(r, 0, 0)).toBe(1000);
    expect(altura(r, 15, 15)).toBeCloseTo(1015);
    expect(altura(r, -50, 500)).toBeCloseTo(1040);
  });
  it('una cresta tapa lo que hay detrás', () => {
    const r = rejilla(80);
    const ojo = { x: 20, y: -100, z: 1050 };
    expect(visible(r, ojo, 20, 40, 1041)).toBe(false);
    expect(visible(rejilla(0), ojo, 20, 40, 1041)).toBe(true);
  });
  it('los nodos de la malla siempre incluyen el último', () => {
    expect(nodos(5, 1)).toEqual([0, 1, 2, 3, 4]);
    expect(nodos(6, 2)).toEqual([0, 2, 4, 5]);
  });
  it('la altura de la malla coincide con los nodos y con un plano', () => {
    const r = rejilla();
    for (const [x, y] of [
      [0, 0],
      [10, 20],
      [40, 40],
    ] as const)
      expect(alturaMalla(r, 1, x, y)).toBeCloseTo(altura(r, x, y));
    // En un plano, cualquier triangulación da la misma altura
    expect(alturaMalla(r, 1, 13, 27)).toBeCloseTo(1027);
    expect(alturaMalla(r, 2, 13, 27)).toBeCloseTo(1027);
  });
});

describe('líneas', () => {
  it('las pistas se pegan al terreno con un vértice cada media celda', () => {
    const r = rejilla();
    const p = drapear(r, [0, 0, 0, 40]);
    expect(p.length / 3).toBe(9);
    for (let i = 0; i < p.length; i += 3) expect(p[i + 2]).toBeCloseTo(altura(r, p[i]!, p[i + 1]!) + ALZADO);
    expect(drapear(r, [0, 0, 10, 0, 10, 10], 0, true).slice(-3)).toEqual([0, 0, 1000]);
  });
  it('en gama baja apoya la pista en la malla a medio detalle, que pasa por debajo de la cresta', () => {
    // Cresta de 30 m en y = 10: la malla con paso 2 solo tiene las filas y = 0, 20 y 40
    const r = rejilla();
    for (let i = 0; i < r.nx; i++) r.datos[r.nx + i]! += 30;
    const malla = (x: number, y: number) => alturaMalla(r, 2, x, y);
    expect(altura(r, 20, 10) - malla(20, 10)).toBeCloseTo(30);
    const p = drapear(r, [20, 0, 20, 40], ALZADO, false, malla);
    for (let i = 0; i < p.length; i += 3) expect(p[i + 2]).toBeCloseTo(malla(p[i]!, p[i + 1]!) + ALZADO);
  });
  it('el cable sale y llega a lo alto de los apoyos y cuelga en medio', () => {
    const c = cable([
      [0, 0, 1000, 6],
      [200, 0, 1000, 10],
    ]);
    expect(c.slice(0, 3)).toEqual([0, 0, 1006]);
    expect(c.slice(-3)).toEqual([200, 0, 1010]);
    const medio = c.length / 3 / 2;
    // Flecha del 2 % de la luz: 4 m por debajo de la recta en el centro
    expect(c[Math.floor(medio) * 3 + 2]).toBeLessThan(1008 - 3.5);
  });
  it('muestrea como mucho los puntos pedidos', () => {
    const linea = Array.from({ length: 3000 }, (_, i) => i);
    expect(muestrear([linea, linea], 100).length).toBeLessThanOrEqual(101);
    expect(muestrear([[1, 2, 3]], 100)).toHaveLength(1);
  });
});

describe('ficha', () => {
  it('pista con sus medidas', () => {
    const f = fichaPista(
      { id: 1, n: 'El Tubo', d: 'roja', g: 0, c: [] },
      {
        n: 'El Tubo',
        d: 'roja',
        longitud: 1830,
        desnivel: 420,
        media: 23,
        maxima: 41,
      },
      0,
    );
    expect(f).toEqual({
      titulo: 'El Tubo',
      tipo: 'Pista roja',
      datos: ['1,8 km', '420 m de desnivel', '23 % de media', '41 % máx.'],
    });
  });
  it('circuito nórdico sin nombre', () => {
    const f = fichaPista(
      { id: 1, n: '', d: 'nordica', c: [] },
      { n: '', d: 'nordica', longitud: 4200, min: 1700, max: 1780, subida: 60 },
      0,
    );
    expect(f.titulo).toBe('Sin nombre en el mapa');
    expect(f.tipo).toBe('Circuito nórdico');
    expect(f.datos).toEqual(['4,2 km', 'entre 1700 y 1780 m', '60 m de subida']);
  });
  it('remonte', () => {
    const f = fichaRemonte({ id: 1, n: '', t: 'chair_lift', c: [], cap: 2400, pl: 4, longitud: 1500, desnivel: 380 });
    expect(f).toEqual({
      titulo: 'Telesilla',
      tipo: 'Telesilla',
      datos: ['1,5 km', '380 m de desnivel', '2400 personas por hora', '4 plazas'],
    });
  });
});
