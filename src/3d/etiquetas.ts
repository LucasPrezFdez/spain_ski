// Nombres sobre el mapa en HTML: cumbres, pueblos, remontes y pistas. Se colocan por prioridad sin solaparse y
// se ocultan los que tapa el relieve.
import { Vector3, type PerspectiveCamera } from 'three';
import { DIFICULTADES, type Dificultad } from '../lib/dificultad.ts';
import { fmtN } from '../lib/formato.ts';
import { dificultadDe, type PistaDibujada } from './pistas.ts';
import { altura, visible } from './relieve.ts';
import type { RemonteDibujado } from './remontes.ts';
import type { Relieve, Vectores } from './tipos.ts';

export type ClaseEtiqueta = 'cumbre' | 'pueblo' | 'refugio' | 'remonte' | 'pista';

interface Candidata {
  clase: ClaseEtiqueta;
  x: number;
  y: number;
  z: number;
  el: HTMLElement;
  w: number;
  h: number;
  puesta: boolean;
  /** Solo en las pistas: se oculta con su dificultad */
  dificultad?: Dificultad;
}

const MAXIMO = 48;
const HOLGURA = 4;

export interface Etiquetas {
  actualizar(camara: PerspectiveCamera, ancho: number, alto: number): void;
  mostrar(clase: ClaseEtiqueta, si: boolean): void;
  /** Oculta los nombres de las pistas de esas dificultades */
  filtrarPistas(ocultas: ReadonlySet<Dificultad>): void;
  destruir(): void;
}

/** Punto a una fracción del recorrido de una polilínea (x, y, z…). */
function enRecorrido(puntos: number[], f: number): [number, number, number] {
  let total = 0;
  for (let i = 3; i < puntos.length; i += 3)
    total += Math.hypot(puntos[i]! - puntos[i - 3]!, puntos[i + 1]! - puntos[i - 2]!);
  let s = total * f;
  for (let i = 3; i < puntos.length; i += 3) {
    const l = Math.hypot(puntos[i]! - puntos[i - 3]!, puntos[i + 1]! - puntos[i - 2]!);
    if (s <= l) {
      const t = l ? s / l : 0;
      return [0, 1, 2].map((k) => puntos[i - 3 + k]! + (puntos[i + k]! - puntos[i - 3 + k]!) * t) as [
        number,
        number,
        number,
      ];
    }
    s -= l;
  }
  return [puntos.at(-3)!, puntos.at(-2)!, puntos.at(-1)!];
}

const largo = (p: number[]) => {
  let l = 0;
  for (let i = 3; i < p.length; i += 3) l += Math.hypot(p[i]! - p[i - 3]!, p[i + 1]! - p[i - 2]!);
  return l;
};

export function crearEtiquetas(
  capa: HTMLElement,
  r: Relieve,
  v: Vectores,
  pistas: PistaDibujada[],
  remontes: RemonteDibujado[],
): Etiquetas {
  const lista: Candidata[] = [];
  const ocultas = new Set<ClaseEtiqueta>();
  let difOcultas: ReadonlySet<Dificultad> = new Set();
  const nueva = (
    clase: ClaseEtiqueta,
    x: number,
    y: number,
    z: number,
    texto: string,
    extra?: string,
    color?: string,
  ) => {
    const el = document.createElement('span');
    el.className = `et et-${clase}`;
    el.textContent = texto;
    if (extra) {
      const s = document.createElement('small');
      s.textContent = extra;
      el.append(' ', s);
    }
    if (color) el.style.setProperty('--c', color);
    el.hidden = true;
    lista.push({ clase, x, y, z, el, w: 0, h: 0, puesta: false });
  };

  // Por orden de prioridad: cumbres (de más alta a más baja), pueblos, remontes y pistas (de más larga a más corta)
  for (const c of [...v.cumbres].sort((a, b) => (b.ele ?? b.z) - (a.ele ?? a.z)))
    nueva('cumbre', c.p[0], c.p[1], c.z + 2, c.n, c.ele ? fmtN(Math.round(c.ele)) : undefined);
  for (const p of v.pueblos) nueva('pueblo', p.p[0], p.p[1], altura(r, p.p[0], p.p[1]) + 4, p.n);
  const conNombre = remontes.filter((d) => d.remonte.n).sort((a, b) => largo(b.puntos) - largo(a.puntos));
  for (const d of conNombre) {
    const [x, y, z] = enRecorrido(d.puntos, 0.5);
    nueva('remonte', x, y, z + 3, d.remonte.n);
  }
  // Una etiqueta por pista con nombre (los tramos de un mismo grupo comparten nombre): en su tramo más largo
  const porGrupo = new Map<string, PistaDibujada>();
  for (const d of pistas) {
    if (!d.pista.n || d.pista.a) continue;
    const clave = d.pista.g != null ? `g${d.pista.g}` : `p${d.pista.id}`;
    const actual = porGrupo.get(clave);
    if (!actual || largo(d.puntos) > largo(actual.puntos)) porGrupo.set(clave, d);
  }
  for (const d of [...porGrupo.values()].sort((a, b) => largo(b.puntos) - largo(a.puntos))) {
    const [x, y, z] = enRecorrido(d.puntos, 0.45);
    const dif = dificultadDe(d.pista);
    nueva('pista', x, y, z + 2, d.pista.n, undefined, DIFICULTADES[dif].colorTexto);
    lista.at(-1)!.dificultad = dif;
  }
  for (const p of v.refugios) nueva('refugio', p.p[0], p.p[1], altura(r, p.p[0], p.p[1]) + 3, p.n);

  capa.append(...lista.map((c) => c.el));
  let medidas = false;
  const medir = () => {
    for (const c of lista) {
      c.el.hidden = false;
      c.el.style.visibility = 'hidden';
    }
    for (const c of lista) {
      c.w = c.el.offsetWidth;
      c.h = c.el.offsetHeight;
    }
    for (const c of lista) {
      c.el.hidden = true;
      c.el.style.visibility = '';
    }
    medidas = true;
  };
  document.fonts?.ready.then(() => (medidas = false));

  const v3 = new Vector3();
  const puestas: [number, number, number, number][] = [];
  return {
    actualizar(camara, ancho, alto) {
      if (!medidas) medir();
      puestas.length = 0;
      const ojo = camara.position;
      let n = 0;
      for (const c of lista) {
        let poner = false;
        if (n < MAXIMO && !ocultas.has(c.clase) && !(c.dificultad && difOcultas.has(c.dificultad))) {
          v3.set(c.x, c.y, c.z).project(camara);
          if (v3.z < 1 && Math.abs(v3.x) < 1 && Math.abs(v3.y) < 1) {
            const px = ((v3.x + 1) / 2) * ancho,
              py = ((1 - v3.y) / 2) * alto;
            // La caja: centrada sobre el punto (las pistas, centradas en él)
            const x0 = px - c.w / 2,
              y0 = c.clase === 'pista' ? py - c.h / 2 : py - c.h - 3;
            const caja: [number, number, number, number] = [
              x0 - HOLGURA,
              y0 - HOLGURA,
              x0 + c.w + HOLGURA,
              y0 + c.h + HOLGURA,
            ];
            const dentroPantalla = caja[0] > 0 && caja[1] > 0 && caja[2] < ancho && caja[3] < alto;
            const libre = puestas.every((o) => caja[2] < o[0] || caja[0] > o[2] || caja[3] < o[1] || caja[1] > o[3]);
            if (dentroPantalla && libre && visible(r, ojo, c.x, c.y, c.z)) {
              poner = true;
              puestas.push(caja);
              n++;
              c.el.style.transform = `translate(${Math.round(x0)}px, ${Math.round(y0)}px)`;
            }
          }
        }
        if (poner !== c.puesta) {
          c.el.hidden = !poner;
          c.puesta = poner;
        }
      }
    },
    mostrar(clase, si) {
      if (si) ocultas.delete(clase);
      else ocultas.add(clase);
    },
    filtrarPistas(o) {
      difOcultas = new Set(o);
    },
    destruir() {
      for (const c of lista) c.el.remove();
    },
  };
}
