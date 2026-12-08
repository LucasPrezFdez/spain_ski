import { describe, expect, it } from 'vitest';
import ciudades from '../src/data/ciudades.json';
import { contraste } from '../src/lib/color.ts';
import { distKm, enlaceRuta } from '../src/lib/distancia.ts';
import { diasEntre, fmtD, fmtE, fmtKm, fmtKmPistas, fmtN, lugarCorto, parseD } from '../src/lib/formato.ts';
import { norm, slug } from '../src/lib/texto.ts';
import { buscarCiudades, ciudadCercana, mensajeErrorGeo, parseCoords } from '../src/lib/ubicacion.ts';

describe('formato', () => {
  it('formatea números y precios en español', () => {
    expect(fmtN(169)).toBe('169');
    expect(fmtN(null)).toBe('–');
    // Intl separa el símbolo con un espacio de no separación (U+00A0) para que «€» no quede solo en otra línea
    expect(fmtE(49)).toBe('49 €');
    expect(fmtE(55.1)).toBe('55,10 €');
    expect(fmtE(null)).toBe('Consultar');
  });
  it('formatea distancias', () => {
    expect(fmtKm(7.74)).toBe('7,7 km');
    expect(fmtKm(130.4)).toBe('130 km');
    expect(fmtKm(null)).toBe('–');
  });
  it('lee y escribe fechas sin desfases de zona horaria', () => {
    const d = parseD('2026-12-08');
    expect(d?.getDate()).toBe(8);
    expect(d?.getMonth()).toBe(11);
    expect(fmtD(d, false)).toBe('8 dic');
    expect(fmtD(d)).toBe('8 dic 2026');
    expect(parseD('sin fecha')).toBeNull();
    expect(diasEntre(new Date(2026, 11, 8, 23, 59), new Date(2026, 11, 10, 0, 1))).toBe(2);
  });
});

describe('texto', () => {
  it('normaliza sin tildes', () => {
    expect(norm('  Ávila ')).toBe('avila');
    expect(slug('Boí Taüll')).toBe('boi-taull');
    expect(slug("Estació d'esquí")).toBe('estacio-d-esqui');
  });
});

describe('distancia', () => {
  it('calcula la distancia en línea recta (Madrid–Barcelona ≈ 505 km)', () => {
    const d = distKm({ lat: 40.4168, lng: -3.7038 }, { lat: 41.3874, lng: 2.1686 });
    expect(d).toBeGreaterThan(500);
    expect(d).toBeLessThan(510);
  });
  it('genera el enlace de ruta con y sin origen', () => {
    expect(enlaceRuta({ lat: 42.78646, lng: -0.53016 }, { lat: 41.6488, lng: -0.8891 })).toContain(
      'origin=41.64880,-0.88910&destination=42.78646,-0.53016',
    );
    expect(enlaceRuta({ lat: 42.78646, lng: -0.53016 })).toContain('query=42.78646,-0.53016');
  });
});

describe('ubicación', () => {
  it('interpreta coordenadas en los formatos habituales', () => {
    expect(parseCoords('42.57, -0.55')).toEqual({ lat: 42.57, lng: -0.55 });
    expect(parseCoords('42.57 -0.55')).toEqual({ lat: 42.57, lng: -0.55 });
    expect(parseCoords('40,4; -3,7')).toEqual({ lat: 40.4, lng: -3.7 });
    expect(parseCoords('28.1 -15.4')).toEqual({ lat: 28.1, lng: -15.4 });
    expect(parseCoords('48.85, 2.35')).toBe('fuera');
    expect(parseCoords('Zaragoza')).toBeNull();
  });
  it('busca ciudades sin tildes, primero las que empiezan por el texto', () => {
    expect(buscarCiudades('avila', ciudades).map((c) => c.n)).toEqual(['Ávila']);
    expect(buscarCiudades('zar', ciudades)[0]?.n).toBe('Zaragoza');
    expect(buscarCiudades('a', ciudades)).toEqual([]);
    const leon = buscarCiudades('leon', ciudades).map((c) => c.n);
    expect(leon[0]).toBe('León');
  });
  it('encuentra la ciudad cercana solo si está a menos de 60 km', () => {
    expect(ciudadCercana({ lat: 42.82, lng: -1.64 }, ciudades)?.n).toBe('Pamplona');
    expect(ciudadCercana({ lat: 45.76, lng: 4.84 }, ciudades)).toBeNull();
  });
  it('explica los errores de geolocalización', () => {
    expect(mensajeErrorGeo(1)).toMatch(/permiso/);
    expect(mensajeErrorGeo(3)).toMatch(/No hemos podido/);
    expect(mensajeErrorGeo(null)).toMatch(/no permite/);
  });
});

describe('color', () => {
  it('calcula el contraste WCAG', () => {
    expect(contraste('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contraste('#1557c0', '#ffffff')).toBeGreaterThan(6);
  });
});

describe('textos cortos de las fichas', () => {
  it('quita la aclaración entre paréntesis de la localidad', () => {
    expect(lugarCorto('Brañavieja (Hermandad de Campoo de Suso)')).toBe('Brañavieja');
    expect(lugarCorto('Lles de Cerdanya (Aransa)')).toBe('Lles de Cerdanya');
    expect(lugarCorto('Jaca')).toBe('Jaca');
  });
  it('km de pistas: un decimal por debajo de 100, enteros por encima', () => {
    expect(fmtKmPistas(30.38)).toBe('30,4');
    expect(fmtKmPistas(114.77)).toBe('115');
    expect(fmtKmPistas(32)).toBe('32');
  });
});
