// Integridad de los datos generados por tools/ (data/estaciones.json y data/pistas/*.json)
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import estaciones from '../data/estaciones.json';
import ajustes from '../research/ajustes.json';
import { contraste } from '../src/lib/color.ts';
import { DIFICULTADES, REMONTES, esDificultad } from '../src/lib/dificultad.ts';
import { esquemaEstacion } from '../src/lib/esquema.ts';
import { forfaitRef } from '../src/lib/precios.ts';

interface Pistas {
  pistas: { id: number; n: string; d: string; a: 0 | 1; c: [number, number][]; l: number }[];
  remontes: { id: number; n: string; t: string; c: [number, number][]; l: number }[];
}
const pistasDe = (id: string): Pistas =>
  JSON.parse(fs.readFileSync(path.join('data', 'pistas', `${id}.json`), 'utf8')) as Pistas;

describe('estaciones', () => {
  it('hay 48 estaciones con identificador único', () => {
    expect(estaciones).toHaveLength(48);
    expect(new Set(estaciones.map((e) => e.id)).size).toBe(48);
  });
  it.each(estaciones.map((e) => [e.id, e] as const))('%s cumple el esquema', (_id, e) => {
    const r = esquemaEstacion.safeParse(e);
    expect(r.success, r.success ? '' : JSON.stringify(r.error.issues, null, 1)).toBe(true);
  });
  it('el forfait de referencia sale de forfaitRef salvo los ajustes manuales', () => {
    const manuales = Object.entries(ajustes).filter(([, a]) => typeof a === 'object' && a && 'forfait_ref' in a);
    expect(manuales.map(([id]) => id).sort()).toEqual(['madrid-snowzone', 'sierra-nevada', 'tavascan']);
    for (const e of estaciones) {
      if (manuales.some(([id]) => id === e.id)) continue;
      expect(e.forfait_ref, e.id).toEqual(forfaitRef(e.precios.forfait));
    }
  });
  it('las estaciones con parte llevan la fecha del parte', () => {
    for (const e of estaciones) {
      if ('estado_hoy' in e && e.estado_hoy) expect(e.estado_fecha, e.id).toBe(ajustes._parte.fecha);
    }
  });
});

describe('pistas y remontes', () => {
  it('cada estación tiene su archivo de trazado', () => {
    for (const e of estaciones) expect(fs.existsSync(path.join('data', 'pistas', `${e.id}.json`)), e.id).toBe(true);
  });
  it('todas las dificultades y tipos de remonte tienen nombre y estilo', () => {
    for (const e of estaciones) {
      const d = pistasDe(e.id);
      for (const p of d.pistas) expect(esDificultad(p.d), `${e.id}: ${p.d}`).toBe(true);
      for (const r of d.remontes) expect(r.t in REMONTES, `${e.id}: ${r.t}`).toBe(true);
    }
  });
  it('conservan el id de OSM y coordenadas válidas', () => {
    for (const e of estaciones) {
      const d = pistasDe(e.id);
      for (const x of [...d.pistas, ...d.remontes]) {
        expect(Number.isInteger(x.id) && x.id > 0).toBe(true);
        expect(x.c.length).toBeGreaterThanOrEqual(2);
      }
    }
  });
});

describe('colores de dificultad', () => {
  it.each(Object.entries(DIFICULTADES))('%s tiene contraste suficiente en claro y en oscuro', (_d, info) => {
    expect(contraste(info.color, '#ffffff')).toBeGreaterThanOrEqual(3);
    expect(contraste(info.colorTexto, '#ffffff')).toBeGreaterThanOrEqual(4.5);
    // Superficies del tema oscuro (--superficie, --superficie-2 y --superficie-3)
    for (const fondo of ['#0b1220', '#111b2e', '#16223a']) {
      expect(contraste(info.textoOscuro, fondo)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
