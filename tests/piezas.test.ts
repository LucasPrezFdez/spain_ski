import { describe, expect, it } from 'vitest';
import { perfilSierra } from '../src/lib/perfil.ts';
import { anoInvierno, lineaTemporada, posicion } from '../src/lib/temporada.ts';
import { cielo, leerPrevision, urlPrevision } from '../src/lib/tiempo.ts';

describe('línea de temporada', () => {
  it('el invierno empieza en noviembre', () => {
    expect(anoInvierno(new Date(2026, 11, 8))).toBe(2026);
    expect(anoInvierno(new Date(2027, 2, 1))).toBe(2026);
    expect(anoInvierno(new Date(2027, 9, 1))).toBe(2027);
  });
  it('sitúa las fechas entre el 1 de noviembre y el 1 de junio', () => {
    expect(posicion(new Date(2026, 10, 1), 2026)).toBe(0);
    expect(posicion(new Date(2027, 5, 1), 2026)).toBe(100);
    expect(posicion(new Date(2027, 7, 1), 2026)).toBe(100);
    const l = lineaTemporada('2026-12-04', '2027-04-13', new Date(2026, 11, 8));
    expect(l.ano).toBe(2026);
    expect(l.meses.map((m) => m.nombre)).toEqual(['nov', 'dic', 'ene', 'feb', 'mar', 'abr', 'may']);
    expect(l.inicio).toBeGreaterThan(14);
    expect(l.inicio).toBeLessThan(16);
    expect(l.fin).toBeGreaterThan(porcentajeDe(2026, 3, 13) - 0.5);
    expect(l.meses.reduce((s, m) => s + m.ancho, 0)).toBeCloseTo(100, 5);
  });
  it('sin fechas: el tramo queda sin dibujar', () => {
    const l = lineaTemporada(null, null, new Date(2026, 11, 8));
    expect(l.inicio).toBeNull();
    expect(l.fin).toBeNull();
  });
});
function porcentajeDe(ano: number, mes: number, dia: number) {
  return posicion(new Date(ano + 1, mes, dia), ano);
}

describe('perfil de sierra', () => {
  const cumbres = [
    { id: 'a', nombre: 'A', lng: -3.4, cota: 3300 },
    { id: 'b', nombre: 'B', lng: 0.5, cota: 2000 },
  ];
  it('la cumbre más alta queda más arriba y el dibujo es siempre el mismo', () => {
    const p = perfilSierra(cumbres);
    const [a, b] = p.cumbres;
    expect(a!.y).toBeLessThan(b!.y);
    expect(a!.x).toBeLessThan(b!.x);
    expect(perfilSierra(cumbres).silueta).toBe(p.silueta);
    expect(p.silueta).toMatch(/^M0,140 L.* Z$/);
  });
});

describe('previsión del tiempo', () => {
  it('códigos en palabras', () => {
    expect(cielo(75)).toEqual({ texto: 'Nieve fuerte', tipo: 'nieve' });
    expect(cielo(3).tipo).toBe('cubierto');
    expect(cielo(1234).texto).toBe('Sin datos');
  });
  it('pide la cima y la base', () => {
    const u = new URL(urlPrevision(42.786, -0.53, 2400, 1530));
    expect(u.searchParams.get('elevation')).toBe('2400,1530');
    expect(u.searchParams.get('latitude')).toBe('42.786,42.786');
    expect(new URL(urlPrevision(42, -0.5, 2000, null)).searchParams.get('latitude')).toBe('42');
  });
  it('lee una o dos cotas', () => {
    const r = (t: number) => ({
      daily: {
        time: ['2026-12-08'],
        weather_code: [73],
        temperature_2m_max: [t],
        temperature_2m_min: [t - 5],
        snowfall_sum: [4.2],
        wind_speed_10m_max: [20],
      },
    });
    const dos = leerPrevision([r(-2), r(4)]);
    expect(dos.cima[0]).toMatchObject({ max: -2, nieve: 4.2, codigo: 73 });
    expect(dos.base?.[0]?.max).toBe(4);
    expect(leerPrevision(r(1)).base).toBeNull();
    expect(() => leerPrevision({})).toThrow();
  });
});
