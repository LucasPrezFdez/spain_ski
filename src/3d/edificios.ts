// Edificios: cada huella de OpenStreetMap levantada hasta su altura (o 7 m), con paredes de piedra clara y
// tejado de pizarra. Todos en una sola malla.
import { BufferAttribute, BufferGeometry, Color, Mesh, MeshLambertMaterial, ShapeUtils, Vector2 } from 'three';
import { altura } from './relieve.ts';
import type { Relieve, Suelo, Vectores } from './tipos.ts';

const PARED = new Color('#ddd3c6');
const TEJADO = new Color('#4f5866');
const ALTO_DEFECTO = 7;

export function crearEdificios(
  r: Relieve,
  edificios: Vectores['edificios'],
  suelo: Suelo = (x, y) => altura(r, x, y),
): Mesh | null {
  const pos: number[] = [],
    nor: number[] = [],
    col: number[] = [];
  const tri = (a: number[], b: number[], c: number[], n: number[], k: Color) => {
    pos.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) {
      nor.push(...n);
      col.push(k.r, k.g, k.b);
    }
  };
  for (const e of edificios) {
    const pts: [number, number][] = [];
    for (let i = 0; i < e.c.length; i += 2) pts.push([e.c[i]!, e.c[i + 1]!]);
    if (pts.length < 3) continue;
    // Orden antihorario visto desde arriba
    const area = pts.reduce((s, [x, y], i) => {
      const [x2, y2] = pts[(i + 1) % pts.length]!;
      return s + x * y2 - x2 * y;
    }, 0);
    if (Math.abs(area) < 4) continue;
    if (area < 0) pts.reverse();
    const suelos = pts.map(([x, y]) => suelo(x, y));
    const bajo = Math.min(...suelos) - 2,
      alto = Math.max(...suelos) + Math.min(e.h ?? ALTO_DEFECTO, 60);
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i]!,
        [bx, by] = pts[(i + 1) % pts.length]!;
      const l = Math.hypot(bx - ax, by - ay) || 1;
      const n = [(by - ay) / l, -(bx - ax) / l, 0];
      tri([ax, ay, bajo], [bx, by, bajo], [bx, by, alto], n, PARED);
      tri([ax, ay, bajo], [bx, by, alto], [ax, ay, alto], n, PARED);
    }
    const caras = ShapeUtils.triangulateShape(
      pts.map(([x, y]) => new Vector2(x, y)),
      [],
    );
    for (const [a = 0, b = 0, c = 0] of caras) {
      const pa = pts[a]!;
      let pb = pts[b]!,
        pc = pts[c]!;
      // Cara hacia arriba (antihoraria vista desde arriba)
      if ((pb[0] - pa[0]) * (pc[1] - pa[1]) - (pc[0] - pa[0]) * (pb[1] - pa[1]) < 0) [pb, pc] = [pc, pb];
      tri([pa[0], pa[1], alto], [pb[0], pb[1], alto], [pc[0], pc[1], alto], [0, 0, 1], TEJADO);
    }
  }
  if (!pos.length) return null;
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  geo.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  geo.computeBoundingSphere();
  const malla = new Mesh(geo, new MeshLambertMaterial({ vertexColors: true }));
  malla.name = 'edificios';
  return malla;
}
