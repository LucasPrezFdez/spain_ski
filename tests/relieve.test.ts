// Los recursos 3D publicados se leen bien y casan con su manifiesto y con la analítica
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodificarArboles, decodificarRelieve, type Manifiesto } from '../src/lib/relieve.ts';

const manifiestos = readdirSync('public/3d')
  .filter((f) => f.endsWith('.json') && f !== 'posteres.json')
  .map((f) => JSON.parse(readFileSync(`public/3d/${f}`, 'utf8')) as Manifiesto);
const leer = (url: string) => readFileSync(`public${url}`);

describe('recursos 3D', () => {
  it('están los tres pilotos', () => {
    expect(manifiestos.map((m) => m.estacion)).toEqual(
      expect.arrayContaining(['formigal-panticosa', 'sierra-nevada', 'navafria']),
    );
    expect(manifiestos.find((m) => m.estacion === 'formigal-panticosa')!.escenas.map((e) => e.id)).toEqual([
      'formigal',
      'panticosa',
    ]);
  });

  for (const m of manifiestos)
    for (const e of m.escenas) {
      it(`${e.id}: el relieve tiene la rejilla del manifiesto y sus cotas`, async () => {
        const alturas = await decodificarRelieve(leer(e.archivos.relieve), e.nx, e.ny);
        expect(alturas).toHaveLength(e.nx * e.ny);
        let min = Infinity,
          max = -Infinity;
        for (const h of alturas) {
          min = Math.min(min, h);
          max = Math.max(max, h);
        }
        expect(min).toBeGreaterThanOrEqual(e.cotas.min);
        expect(max).toBeLessThanOrEqual(e.cotas.max);
        expect(max - min).toBeGreaterThan(100);
      });

      it(`${e.id}: los árboles caen dentro de la escena`, async () => {
        const arboles = await decodificarArboles(leer(e.archivos.arboles), e);
        expect(arboles).toHaveLength(e.arboles);
        const ancho = (e.nx - 1) * e.celda,
          alto = (e.ny - 1) * e.celda;
        for (const a of arboles.slice(0, 500)) {
          expect(a.x).toBeGreaterThanOrEqual(e.x0);
          expect(a.x).toBeLessThanOrEqual(e.x0 + ancho);
          expect(a.y).toBeGreaterThanOrEqual(e.y0);
          expect(a.y).toBeLessThanOrEqual(e.y0 + alto);
          expect([0, 1]).toContain(a.especie);
        }
      });
    }

  it('las cotas de las cumbres de Sierra Nevada salen de nuestro relieve', () => {
    const e = manifiestos.find((m) => m.estacion === 'sierra-nevada')!.escenas[0]!;
    const v = JSON.parse(leer(e.archivos.vectores).toString()) as { cumbres: { n: string; ele?: number; z: number }[] };
    const veleta = v.cumbres.find((c) => c.n === 'Pico del Veleta');
    expect(veleta).toBeDefined();
    expect(Math.abs(veleta!.z - 3396)).toBeLessThan(25);
  });
});
