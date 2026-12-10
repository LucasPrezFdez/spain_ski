import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Estacion } from '../src/lib/esquema.ts';
import ciudades from '../src/data/ciudades.json';
import {
  cercanas,
  cercanasEnRadio,
  ciudadesCercanas,
  descripcionFicha,
  dominio,
  jsonldFicha,
} from '../src/lib/ficha.ts';
import { agruparPistas, listaRemontes, resumenGrupo, type Analitica, type DatosPistas } from '../src/lib/pistas.ts';
import { zonaDe, zonas } from '../src/lib/zonas.ts';

const estaciones: Estacion[] = JSON.parse(readFileSync('data/estaciones.json', 'utf8'));
const porId = (id: string) => estaciones.find((e) => e.id === id)!;
const pistas = (id: string): DatosPistas => JSON.parse(readFileSync(`data/pistas/${id}.json`, 'utf8'));

describe('agruparPistas', () => {
  const grupos = agruparPistas(pistas('candanchu').pistas);
  it('ordena las dificultades de verde a negra', () => {
    const orden = grupos.map((g) => g.dificultad);
    expect(orden.indexOf('verde')).toBeLessThan(orden.indexOf('azul'));
    expect(orden.indexOf('roja')).toBeLessThan(orden.indexOf('negra'));
  });
  it('junta los tramos con el mismo nombre y conserva la longitud total', () => {
    const total = pistas('candanchu').pistas.reduce((s, p) => s + p.l, 0);
    expect(grupos.reduce((s, g) => s + g.metros, 0)).toBeCloseTo(total, 6);
    for (const g of grupos) {
      const nombres = g.pistas.map((p) => p.nombre.toLowerCase());
      expect(new Set(nombres).size).toBe(nombres.length);
    }
  });
  it('cuenta los tramos sin nombre aparte', () => {
    const g = agruparPistas([
      { id: 1, n: '', d: 'azul', a: 0, c: [], l: 100 },
      { id: 2, n: 'Tubo', d: 'azul', a: 0, c: [], l: 200 },
      { id: 3, n: 'tubo', d: 'azul', a: 0, c: [], l: 50 },
      { id: 4, n: 'X', d: 'rara', a: 0, c: [], l: 10 },
    ]);
    expect(g[0]).toMatchObject({
      dificultad: 'azul',
      metros: 350,
      sinNombre: 1,
      pistas: [{ nombre: 'Tubo', metros: 250, tramos: 2 }],
    });
    expect(g[1]!.dificultad).toBe('sin-dato');
  });
  it('resume cada grupo con sus pistas, o sus tramos si no hay nombres, y los kilómetros', () => {
    const [azul, roja, nordica] = agruparPistas([
      { id: 1, n: 'Tubo', d: 'azul', a: 0, c: [], l: 1200 },
      { id: 2, n: 'Sarrios', d: 'azul', a: 0, c: [], l: 900 },
      { id: 3, n: 'Bosque', d: 'nordica', a: 0, c: [], l: 5000 },
      { id: 4, n: '', d: 'roja', a: 0, c: [], l: 400 },
    ]);
    expect(resumenGrupo(azul!)).toBe('2 pistas · 2,1 km');
    expect(resumenGrupo(nordica!)).toBe('1 circuito · 5 km');
    expect(resumenGrupo(roja!)).toBe('1 tramo · 0,4 km');
  });
});

describe('listaRemontes', () => {
  it('pone primero los que tienen nombre y traduce el tipo', () => {
    const l = listaRemontes([
      { id: 1, n: '', t: 'drag_lift', c: [], l: 300 },
      { id: 2, n: 'Tuca Blanca', t: 'chair_lift', c: [], l: 900, cap: 1800, pl: 4 },
    ]);
    expect(l.map((r) => r.nombre)).toEqual(['Tuca Blanca', '']);
    expect(l[0]).toMatchObject({ tipo: 'Telesilla', capacidad: 1800, plazas: 4, desnivel: null });
  });
});

describe('analítica de pistas y remontes', () => {
  const analitica = (id: string): Analitica => JSON.parse(readFileSync(`data/analitica/${id}.json`, 'utf8'));
  it('cada pista con nombre recibe sus medidas por dificultad y nombre, sin distinguir tildes', () => {
    const a: Analitica = {
      cotas: { min: 1500, max: 2000 },
      orientacion: null,
      pistas: [
        {
          n: 'El Tubo',
          d: 'roja',
          ids: [2],
          longitud: 820,
          salida: 2000,
          llegada: 1800,
          desnivel: 200,
          media: 25,
          maxima: 41,
        },
      ],
      remontes: [{ id: 9, base: 1500, cima: 1900, desnivel: 400, longitud: 1300, inclinacion: 32 }],
    };
    const g = agruparPistas(
      [
        { id: 1, n: 'el tubo', d: 'azul', a: 0, c: [], l: 100 },
        { id: 2, n: 'El Túbo', d: 'roja', a: 0, c: [], l: 800 },
      ],
      a,
    );
    expect(g.find((x) => x.dificultad === 'azul')!.pistas[0]!.medidas).toBeUndefined();
    expect(g.find((x) => x.dificultad === 'roja')!.pistas[0]!.medidas).toMatchObject({ desnivel: 200, media: 25 });
    expect(listaRemontes([{ id: 9, n: 'A', t: 'chair_lift', c: [], l: 1200 }], a)[0]!.desnivel).toBe(400);
  });
  it('en Formigal-Panticosa casi todas las pistas con nombre tienen desnivel, y todos los remontes', () => {
    const datos = pistas('formigal-panticosa');
    const a = analitica('formigal-panticosa');
    const conNombre = agruparPistas(datos.pistas, a).flatMap((g) => g.pistas);
    const medidas = conNombre.filter((p) => p.medidas);
    expect(medidas.length / conNombre.length).toBeGreaterThan(0.9);
    expect(listaRemontes(datos.remontes, a).every((r) => r.desnivel != null && r.desnivel >= 0)).toBe(true);
    // Las cotas medidas casan con las oficiales (1.145–2.265 m)
    expect(Math.abs(a.cotas.min - 1145)).toBeLessThan(60);
    expect(Math.abs(a.cotas.max - 2265)).toBeLessThan(60);
  });
  it('las bajadas van cuesta abajo y la pendiente máxima no es menor que la media', () => {
    for (const id of ['formigal-panticosa', 'sierra-nevada', 'candanchu']) {
      for (const p of analitica(id).pistas.filter((x) => x.desnivel != null)) {
        expect(p.salida!).toBeGreaterThanOrEqual(p.llegada!);
        expect(p.maxima!).toBeGreaterThanOrEqual(p.media!);
      }
    }
  });
});

describe('zonas', () => {
  it('da un slug por cordillera y deja fuera la pista cubierta', () => {
    expect(zonaDe('Cordillera Cantábrica')).toEqual({ nombre: 'Cordillera Cantábrica', slug: 'cordillera-cantabrica' });
    expect(zonaDe('Pista cubierta')).toBeNull();
    const z = zonas(estaciones);
    expect(z[0]!.nombre).toBe('Pirineo');
    expect(z.reduce((s, x) => s + x.estaciones, 0)).toBe(
      estaciones.filter((e) => e.cordillera !== 'Pista cubierta').length,
    );
  });
});

describe('ficha', () => {
  it('las cercanas de Candanchú empiezan por Astún y no incluyen cerradas', () => {
    const c = cercanas(porId('candanchu'), estaciones);
    expect(c[0]!.e.id).toBe('astun');
    expect(c).toHaveLength(4);
    expect(c.every((x) => x.e.estado !== 'cerrada')).toBe(true);
    expect(c.map((x) => x.km)).toEqual([...c.map((x) => x.km)].sort((a, b) => a - b));
  });
  it('la descripción cabe en lo que muestran los buscadores', () => {
    for (const e of estaciones) expect(descripcionFicha(e).length, e.id).toBeLessThanOrEqual(175);
    expect(descripcionFicha(porId('candanchu'))).toBe(
      'Candanchú (Aísa, Huesca): 50,5 km de pistas, cota máxima de 2400 m, forfait de día a 59,50 €. Si abre hoy, precios, plano de pistas y cómo llegar.',
    );
  });
  it('genera SkiResort y BreadcrumbList', () => {
    const url = new URL('https://ejemplo.es/estacion/candanchu/');
    const [estacion, migas] = jsonldFicha(porId('candanchu'), url, [
      { nombre: 'Estaciones', url: new URL('https://ejemplo.es/') },
      { nombre: 'Candanchú', url },
    ]);
    expect(estacion).toMatchObject({ '@type': 'SkiResort', name: 'Candanchú', telephone: '+34 974 373 194' });
    expect(migas).toMatchObject({ '@type': 'BreadcrumbList' });
    expect(estacion).not.toHaveProperty('image');
    const [conPoster] = jsonldFicha(
      porId('candanchu'),
      url,
      [],
      new URL('https://ejemplo.es/3d/posteres/candanchu-og.1.jpg'),
    );
    expect(conPoster).toMatchObject({ image: 'https://ejemplo.es/3d/posteres/candanchu-og.1.jpg' });
  });
  it('dominio quita el www', () => {
    expect(dominio('https://www.baqueira.es/es/forfaits')).toBe('baqueira.es');
  });
});

describe('cómo llegar y cercanas', () => {
  it('ciudades: las más cercanas y Madrid y Barcelona, de cerca a lejos', () => {
    const c = ciudadesCercanas(porId('candanchu').coordenadas, ciudades, 3);
    expect(c[0]!.nombre).toBe('Jaca');
    expect(c.map((x) => x.nombre)).toContain('Madrid');
    expect(c.map((x) => x.nombre)).toContain('Barcelona');
    expect(c.map((x) => x.km)).toEqual([...c.map((x) => x.km)].sort((a, b) => a - b));
  });
  it('cercanas: solo las de menos de 150 km y sin la pista cubierta', () => {
    const r = cercanasEnRadio(porId('candanchu'), estaciones);
    expect(r.enRadio).toBe(true);
    expect(r.lista.every((x) => x.km <= 150)).toBe(true);
    const sn = cercanasEnRadio(porId('sierra-nevada'), estaciones);
    expect(sn.enRadio).toBe(false);
    expect(sn.lista).toHaveLength(2);
    expect(sn.lista.map((x) => x.e.tipo)).not.toContain('indoor');
  });
});
