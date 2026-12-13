import { describe, expect, it } from 'vitest';
import ciudades from '../src/data/ciudades.json';
import type { ClaveEstado } from '../src/lib/estado.ts';
import {
  FILTROS_INICIALES,
  filtrosAGuardar,
  filtrosDeURL,
  filtrosGuardados,
  claveOrdenEstado,
  ordenar,
  pasaFiltros,
  resumenCerca,
  resumenPortada,
  titularPortada,
  urlDeFiltros,
  type FichaIndice,
} from '../src/lib/portada.ts';
import { resolverDesde, type Ciudad } from '../src/lib/ubicacion.ts';

const ficha = (p: Partial<FichaIndice> & { id: string }): FichaIndice => ({
  nombre: p.id,
  tipo: 'alpina',
  estado: 'operativa',
  lat: 42,
  lng: -0.5,
  precio: null,
  km: null,
  provincia: 'Huesca',
  busca: p.id,
  ...p,
});

const candanchu = ficha({
  id: 'candanchu',
  nombre: 'Candanchú',
  lat: 42.786,
  lng: -0.53,
  precio: 59.5,
  km: 50.5,
  busca: 'candanchu aisa huesca aragon',
});
const astun = ficha({
  id: 'astun',
  nombre: 'Astún',
  lat: 42.81,
  lng: -0.505,
  precio: 63,
  km: 50,
  busca: 'astun jaca huesca',
});
const linza = ficha({
  id: 'linza',
  nombre: 'Linza',
  tipo: 'nordica',
  lat: 42.86,
  lng: -0.79,
  km: 7.5,
  busca: 'linza anso',
});
const valcotos = ficha({ id: 'valcotos', nombre: 'Valcotos', estado: 'cerrada', lat: 40.86, lng: -3.96 });
const snowzone = ficha({ id: 'madrid-snowzone', nombre: 'Madrid SnowZone', tipo: 'indoor', lat: 40.29, lng: -3.92 });
const todas = [candanchu, astun, linza, valcotos, snowzone];
const claves = new Map<string, ClaveEstado>([
  ['candanchu', 'abierta'],
  ['astun', 'abierta'],
  ['linza', 'info'],
  ['valcotos', 'cerrada'],
  ['madrid-snowzone', 'info'],
]);
const visibles = (f = FILTROS_INICIALES) => todas.filter((x) => pasaFiltros(x, f, claves.get(x.id)!)).map((x) => x.id);

describe('pasaFiltros', () => {
  it('por defecto oculta solo las cerradas esta temporada', () => {
    expect(visibles()).toEqual(['candanchu', 'astun', 'linza', 'madrid-snowzone']);
    expect(visibles({ ...FILTROS_INICIALES, cerradas: true })).toHaveLength(5);
  });
  it('filtra por tipo (la pista cubierta solo con «Todas»)', () => {
    expect(visibles({ ...FILTROS_INICIALES, tipo: 'nordica' })).toEqual(['linza']);
    expect(visibles({ ...FILTROS_INICIALES, tipo: 'alpina' })).toEqual(['candanchu', 'astun']);
  });
  it('solo abiertas hoy', () => {
    expect(visibles({ ...FILTROS_INICIALES, abiertas: true })).toEqual(['candanchu', 'astun']);
  });
  it('busca sin tildes y por varias palabras', () => {
    expect(visibles({ ...FILTROS_INICIALES, q: 'Candanchú' })).toEqual(['candanchu']);
    expect(visibles({ ...FILTROS_INICIALES, q: 'huesca ASTÚN' })).toEqual(['astun']);
    expect(visibles({ ...FILTROS_INICIALES, q: 'huesca' })).toEqual(['candanchu', 'astun']);
  });
});

describe('ordenar', () => {
  const lista = [
    { f: linza, d: 30 },
    { f: astun, d: 3 },
    { f: candanchu, d: 0 },
    { f: snowzone, d: null },
  ];
  const ids = (o: Parameters<typeof ordenar>[1]) => ordenar(lista, o).map((x) => x.f.id);
  it('por distancia, sin distancia al final', () =>
    expect(ids('distancia')).toEqual(['candanchu', 'astun', 'linza', 'madrid-snowzone']));
  it('por nombre en español', () => expect(ids('nombre')).toEqual(['astun', 'candanchu', 'linza', 'madrid-snowzone']));
  it('por precio, sin precio al final', () =>
    expect(ids('precio')).toEqual(['candanchu', 'astun', 'linza', 'madrid-snowzone']));
  it('por km, de más a menos', () => expect(ids('km')).toEqual(['candanchu', 'astun', 'linza', 'madrid-snowzone']));
  it('por estado: abiertas, luego las que abren antes, luego el resto', () => {
    const d = (s: string) => new Date(s);
    const e = (clave: ClaveEstado, inicio: Date | null = null) => claveOrdenEstado({ clave, inicio });
    const l = [
      { f: linza, d: null, e: e('cerrada') },
      { f: astun, d: null, e: e('pronto', d('2026-12-19')) },
      { f: snowzone, d: null, e: e('info') },
      { f: valcotos, d: null, e: e('pronto', d('2026-12-12')) },
      { f: candanchu, d: null, e: e('abierta', d('2026-12-01')) },
    ];
    expect(ordenar(l, 'estado').map((x) => x.f.id)).toEqual([
      'candanchu',
      'valcotos',
      'astun',
      'madrid-snowzone',
      'linza',
    ]);
  });
});

describe('titular de la portada', () => {
  it('concuerda con el número', () => {
    expect(titularPortada(0, 48, true)).toBe('Hoy no hay estaciones abiertas');
    expect(titularPortada(1, 48, true)).toBe('1 estación de esquí abierta hoy');
    expect(titularPortada(7, 48, true)).toBe('7 estaciones de esquí abiertas hoy');
  });
  it('con el parte caducado no dice que no hay ninguna abierta', () => {
    expect(titularPortada(0, 48, false)).toBe('48 estaciones de esquí en España');
  });
  it('la línea de debajo dice de cuándo es el parte', () => {
    const parte = new Date(2026, 11, 13);
    expect(resumenPortada(48, parte, true)).toBe('De las 48 de España, según el parte del 13 de diciembre.');
    expect(resumenPortada(48, parte, false)).toBe(
      'El último parte es del 13 de diciembre; hasta el siguiente, cada estación muestra sus fechas de temporada.',
    );
    expect(resumenPortada(48, null, false)).toBe('Sin parte de nieve: cada estación muestra sus fechas de temporada.');
  });
});

describe('resumenCerca', () => {
  it('la más cercana, la más cercana abierta y la más barata', () => {
    const r = resumenCerca(todas, claves, { lat: 42.85, lng: -0.79 });
    expect(r.map((x) => x.elegida?.f.id ?? null)).toEqual(['linza', 'candanchu', 'candanchu']);
  });
  it('sin abiertas ni alpinas en el radio', () => {
    const r = resumenCerca(todas, new Map(), { lat: 37.1, lng: -3.4 });
    expect(r[1]!.elegida).toBeNull();
    expect(r[2]!.elegida).toBeNull();
    expect(r[0]!.elegida?.f.tipo).not.toBe('indoor');
  });
});

describe('filtros en la dirección y en el navegador', () => {
  it('lee la dirección sobre los guardados', () => {
    const f = filtrosDeURL(new URLSearchParams('tipo=nordica&abiertas=1&orden=precio&q=jaca'), FILTROS_INICIALES);
    expect(f).toEqual({ q: 'jaca', tipo: 'nordica', abiertas: true, cerradas: false, orden: 'precio' });
    expect(filtrosDeURL(new URLSearchParams('tipo=xx&orden=yy'), FILTROS_INICIALES)).toEqual(FILTROS_INICIALES);
  });
  it('escribe solo lo que no es por defecto', () => {
    expect(urlDeFiltros(FILTROS_INICIALES, null).toString()).toBe('');
    expect(urlDeFiltros({ ...FILTROS_INICIALES, orden: 'distancia', abiertas: true }, 'Zaragoza').toString()).toBe(
      'desde=Zaragoza&abiertas=1',
    );
    expect(urlDeFiltros({ ...FILTROS_INICIALES, orden: 'distancia' }, null, true).toString()).toBe('');
  });
  it('guarda y recupera (versión 3), sin la búsqueda de texto', () => {
    const f = { q: 'jaca', tipo: 'alpina', abiertas: true, cerradas: true, orden: 'km' } as const;
    expect(filtrosGuardados(filtrosAGuardar(f))).toEqual({ ...f, q: '' });
    expect(filtrosGuardados('{"tipo":"alpina"}')).toEqual(FILTROS_INICIALES);
    expect(filtrosGuardados('roto')).toEqual(FILTROS_INICIALES);
  });
});

describe('resolverDesde', () => {
  const c = ciudades as Ciudad[];
  it('ciudad exacta, sin tildes', () => expect(resolverDesde('avila', c)?.nombre).toBe('Ávila'));
  it('coordenadas', () =>
    expect(resolverDesde('42.57, -0.55', c)).toMatchObject({ lat: 42.57, origen: 'coordenadas' }));
  it('nada reconocible o fuera de España', () => {
    expect(resolverDesde('qqqq', c)).toBeNull();
    expect(resolverDesde('48.85, 2.35', c)).toBeNull();
  });
});
