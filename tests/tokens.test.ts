// Contraste de los tokens de color (src/styles/tokens.css) en los temas claro y oscuro
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contraste } from '../src/lib/color.ts';

const css = fs.readFileSync('src/styles/tokens.css', 'utf8');

/** Lee los tokens de color: «--x: #abc» o «--x: light-dark(#claro, #oscuro)». */
function leerTokens(): Record<string, { claro: string; oscuro: string }> {
  const tokens: Record<string, { claro: string; oscuro: string }> = {};
  for (const m of css.matchAll(
    /--([\w-]+):\s*(light-dark\(\s*(#[0-9a-f]{6})\s*,\s*(#[0-9a-f]{6})\s*\)|#[0-9a-f]{6});/gi,
  )) {
    const [, nombre, valor, claro, oscuro] = m;
    tokens[nombre!] = claro ? { claro, oscuro: oscuro! } : { claro: valor!, oscuro: valor! };
  }
  return tokens;
}
const T = leerTokens();
const tema = ['claro', 'oscuro'] as const;

// [primer plano, fondo, mínimo]: 4,5 para texto normal, 3 para controles y texto grande
const PARES: [string, string, number][] = [
  ['tinta', 'superficie', 4.5],
  ['tinta', 'superficie-2', 4.5],
  ['tinta', 'superficie-3', 4.5],
  ['tinta-2', 'superficie', 4.5],
  ['tinta-2', 'superficie-2', 4.5],
  ['tinta-3', 'superficie', 4.5],
  ['tinta-3', 'superficie-2', 4.5],
  ['enlace', 'superficie', 4.5],
  ['enlace', 'superficie-2', 4.5],
  ['enlace-hover', 'superficie', 4.5],
  ['acento', 'superficie', 4.5],
  ['acento', 'superficie-2', 4.5],
  ['marca-tinta', 'marca', 4.5],
  ['marca-tinta', 'marca-hover', 4.5],
  ['banda-tinta', 'banda', 4.5],
  ['enlace', 'marca-suave', 4.5],
  ['tinta', 'marca-suave', 4.5],
  ['linea-control', 'superficie', 3],
  ['linea-control', 'superficie-2', 3],
  ['foco', 'superficie', 3],
  ['foco', 'superficie-2', 3],
  ['abierta-tinta', 'abierta-fondo', 4.5],
  ['pronto-tinta', 'pronto-fondo', 4.5],
  ['info-tinta', 'info-fondo', 4.5],
  ['cerrada-tinta', 'cerrada-fondo', 4.5],
  // Puntos de estado y marcadores del mapa (elementos gráficos: 3:1)
  ['abierta-marca', 'superficie', 3],
  ['pronto-marca', 'superficie', 3],
  ['info-marca', 'superficie', 3],
  ['cerrada-marca', 'superficie', 3],
];

describe('tokens de color', () => {
  it('se leen todos los tokens usados en las pruebas', () => {
    for (const [a, b] of PARES) {
      expect(T[a], a).toBeDefined();
      expect(T[b], b).toBeDefined();
    }
  });
  for (const t of tema) {
    it.each(PARES)(`${t}: --%s sobre --%s ≥ %s:1`, (a, b, min) => {
      expect(contraste(T[a]![t], T[b]![t])).toBeGreaterThanOrEqual(min);
    });
  }
});
