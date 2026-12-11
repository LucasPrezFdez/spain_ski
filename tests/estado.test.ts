import { describe, expect, it } from 'vitest';
import { abiertaHoy, estadoDe } from '../src/lib/estado.ts';

type Datos = Parameters<typeof estadoDe>[0];
const base: Datos = {
  estado: 'operativa',
  tipo: 'alpina',
  temporada: { inicio_previsto: '2026-12-04', fin_previsto: '2027-04-13' },
  estado_hoy: 'abierta',
  estado_fecha: '2026-12-08',
};
const dia = (d: number, m = 12, a = 2026) => new Date(a, m - 1, d, 10, 30);

describe('estadoDe', () => {
  it('usa el parte del mismo día', () => {
    expect(estadoDe(base, dia(8))).toMatchObject({ clave: 'abierta', texto: 'Abierta hoy' });
    expect(abiertaHoy(base, dia(8))).toBe(true);
  });
  it('sigue mostrando el parte de ayer, con su fecha, y no uno más antiguo', () => {
    expect(estadoDe(base, dia(9))).toMatchObject({ clave: 'abierta', texto: 'Abierta (parte del 8 dic)' });
    expect(estadoDe(base, dia(10))).toMatchObject({ clave: 'info', parte: null });
  });
  it('ignora un parte caducado y vuelve a las fechas de temporada', () => {
    const e = estadoDe(base, dia(20));
    expect(e.clave).toBe('info');
    expect(e.texto).toBe('En temporada desde el 4 dic');
    expect(e.parte).toBeNull();
  });
  it('anuncia la apertura de una estación pendiente', () => {
    const pendiente: Datos = {
      ...base,
      estado_hoy: 'pendiente',
      temporada: { ...base.temporada, inicio_previsto: '2026-12-19' },
    };
    expect(estadoDe(pendiente, dia(8))).toMatchObject({ clave: 'pronto', texto: 'Abre el 19 dic' });
    const sinFecha: Datos = {
      ...base,
      estado_hoy: 'pendiente',
      temporada: { ...base.temporada, inicio_previsto: null },
    };
    expect(estadoDe(sinFecha, dia(8))).toMatchObject({ clave: 'pronto', texto: 'Sin abrir aún' });
    expect(estadoDe(sinFecha, dia(9)).texto).toBe('Sin abrir (parte del 8 dic)');
  });
  it('distingue una estación que ya abrió y hoy está cerrada', () => {
    const cerrada: Datos = { ...base, estado_hoy: 'cerrada' };
    expect(estadoDe(cerrada, dia(8))).toMatchObject({ clave: 'pronto', texto: 'Cerrada hoy' });
    expect(estadoDe(cerrada, dia(9)).texto).toBe('Cerrada (parte del 8 dic)');
    expect(abiertaHoy(cerrada, dia(8))).toBe(false);
  });
  it('sin parte, usa las fechas de temporada', () => {
    const sinParte: Datos = { ...base, estado_hoy: undefined, estado_fecha: undefined };
    expect(estadoDe(sinParte, dia(1))).toMatchObject({ clave: 'pronto', texto: 'Abre el 4 dic' });
    expect(estadoDe(sinParte, dia(8))).toMatchObject({ clave: 'info', texto: 'En temporada desde el 4 dic' });
    const sinNada: Datos = { ...sinParte, temporada: { inicio_previsto: null, fin_previsto: null } };
    expect(estadoDe(sinNada, dia(8))).toMatchObject({ clave: 'info', texto: 'Sin parte de hoy' });
  });
  it('las cerradas, inciertas y terminadas van antes que cualquier parte', () => {
    expect(estadoDe({ ...base, estado: 'cerrada' }, dia(8))).toMatchObject({
      clave: 'cerrada',
      texto: 'Cerrada esta temporada',
    });
    expect(estadoDe({ ...base, estado: 'incierta' }, dia(8))).toMatchObject({
      clave: 'cerrada',
      texto: 'Temporada sin confirmar',
    });
    expect(estadoDe(base, dia(20, 4, 2027))).toMatchObject({ clave: 'cerrada', texto: 'Temporada terminada' });
  });
  it('la pista cubierta abre todo el año', () => {
    expect(estadoDe({ ...base, tipo: 'indoor', estado_hoy: undefined }, dia(8))).toMatchObject({
      clave: 'info',
      texto: 'Abierta todo el año',
    });
  });
});
