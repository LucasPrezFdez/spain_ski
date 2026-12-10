// Remontes: cable con su flecha entre apoyos, torres instanciadas y una caseta en cada extremo.
// Las cintas y telecuerdas, sin torres, van pegadas al suelo.
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Points,
  PointsMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { drapear } from './pistas.ts';
import { altura } from './relieve.ts';
import type { Relieve, RemonteVector, Suelo } from './tipos.ts';

const FLECHA = 0.02;
const COLOR_CABLE = 0x1b2433;
const COLOR_TORRE = new Color('#5c6573');
const COLOR_CASETA = new Color('#3d4a5c');

export interface RemonteDibujado {
  remonte: RemonteVector;
  /** Puntos del cable (x, y, z…) */
  puntos: number[];
}

export interface CapaRemontes {
  grupo: Group;
  dibujados: RemonteDibujado[];
  materiales: LineMaterial[];
  resaltar(r: RemonteVector | null): void;
}

/** Cable entre apoyos: una parábola por vano con flecha del 2 % de la luz. */
export function cable(torres: [number, number, number, number][]): number[] {
  const sal: number[] = [];
  for (let i = 1; i < torres.length; i++) {
    const [ax, ay, as, aa] = torres[i - 1]!,
      [bx, by, bs, ba] = torres[i]!;
    const za = as + aa,
      zb = bs + ba;
    const luz = Math.hypot(bx - ax, by - ay);
    const trozos = Math.max(2, Math.min(16, Math.ceil(luz / 20)));
    for (let s = i === 1 ? 0 : 1; s <= trozos; s++) {
      const t = s / trozos;
      sal.push(ax + (bx - ax) * t, ay + (by - ay) * t, za + (zb - za) * t - 4 * FLECHA * luz * t * (1 - t));
    }
  }
  return sal;
}

function segmentos(puntos: number[]): number[] {
  const seg: number[] = [];
  for (let i = 3; i < puntos.length; i += 3) seg.push(...puntos.slice(i - 3, i + 3));
  return seg;
}

function linea(seg: number[], ancho: number, color: number, borde = false) {
  const geo = new LineSegmentsGeometry();
  geo.setPositions(seg);
  const mat = new LineMaterial({ linewidth: ancho, color, worldUnits: false, depthWrite: !borde });
  return { linea: new LineSegments2(geo, mat), mat };
}

export function crearRemontes(
  r: Relieve,
  remontes: RemonteVector[],
  anchoBase = 1,
  suelo: Suelo = (x, y) => altura(r, x, y),
): CapaRemontes {
  const grupo = new Group();
  grupo.name = 'remontes';
  const dibujados: RemonteDibujado[] = [];
  const segCable: number[] = [],
    segRas: number[] = [];
  const torres: { x: number; y: number; z: number; alto: number }[] = [];
  const casetas: { x: number; y: number; z: number; rumbo: number; grande: boolean }[] = [];
  for (const rem of remontes) {
    if (rem.c.length < 4) continue;
    if (rem.torres && rem.torres.length >= 2) {
      const puntos = cable(rem.torres);
      dibujados.push({ remonte: rem, puntos });
      segCable.push(...segmentos(puntos));
      const ap = rem.torres;
      ap.slice(1, -1).forEach(([x, y, z, alto]) => torres.push({ x, y, z, alto }));
      const grande = rem.t === 'gondola' || rem.t === 'cable_car' || rem.t === 'chair_lift' || rem.t === 'mixed_lift';
      for (const [k, vecino] of [
        [0, 1],
        [ap.length - 1, ap.length - 2],
      ] as const) {
        const [x, y, z] = ap[k]!,
          [vx, vy] = ap[vecino]!;
        casetas.push({ x, y, z, rumbo: Math.atan2(vy - y, vx - x), grande });
      }
    } else {
      const puntos = drapear(r, rem.c, 1, false, suelo);
      dibujados.push({ remonte: rem, puntos });
      segRas.push(...segmentos(puntos));
    }
  }
  const materiales: LineMaterial[] = [];
  if (segCable.length) {
    const l = linea(segCable, 1.6 * anchoBase, COLOR_CABLE);
    l.linea.renderOrder = 3;
    grupo.add(l.linea);
    materiales.push(l.mat);
  }
  if (segRas.length) {
    const l = linea(segRas, 2.5 * anchoBase, 0x3d4a5c);
    l.linea.renderOrder = 3;
    grupo.add(l.linea);
    materiales.push(l.mat);
  }

  // Torres: un prisma fino desde un poco bajo el suelo hasta el cable
  const m = new Matrix4(),
    q = new Quaternion(),
    eje = new Vector3(0, 0, 1);
  // Un punto en lo alto de cada apoyo, como en los planos de pistas: distingue el cable de una pista negra
  const apoyos = dibujados.flatMap((d) => (d.remonte.torres ?? []).map(([x, y, z, alto]) => [x, y, z + alto]));
  if (apoyos.length) {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(apoyos.flat()), 3));
    const puntos = new Points(
      geo,
      new PointsMaterial({ color: COLOR_CABLE, size: 4 * anchoBase, sizeAttenuation: false }),
    );
    puntos.renderOrder = 3;
    puntos.name = 'apoyos';
    grupo.add(puntos);
  }
  if (torres.length) {
    const geo = new BoxGeometry(1, 1, 1).translate(0, 0, 0.5);
    const mat = new MeshLambertMaterial({ color: COLOR_TORRE });
    const inst = new InstancedMesh(geo, mat, torres.length);
    torres.forEach((t, i) => {
      m.compose(new Vector3(t.x, t.y, t.z - 2), q.identity(), new Vector3(1.4, 1.4, t.alto + 2));
      inst.setMatrixAt(i, m);
    });
    inst.name = 'torres';
    grupo.add(inst);
  }
  if (casetas.length) {
    const geo = new BoxGeometry(1, 1, 1).translate(0, 0, 0.5);
    const mat = new MeshLambertMaterial({ color: COLOR_CASETA });
    const inst = new InstancedMesh(geo, mat, casetas.length);
    casetas.forEach((c, i) => {
      const s = c.grande ? new Vector3(16, 10, 7) : new Vector3(6, 4, 3.5);
      m.compose(new Vector3(c.x, c.y, c.z - 3), q.setFromAxisAngle(eje, c.rumbo), s.setZ(s.z + 3));
      inst.setMatrixAt(i, m);
    });
    inst.name = 'casetas';
    grupo.add(inst);
  }

  let resalte: LineSegments2[] = [];
  const resaltar = (rem: RemonteVector | null) => {
    for (const l of resalte) {
      grupo.remove(l);
      l.geometry.dispose();
      (l.material as LineMaterial).dispose();
    }
    resalte = [];
    const d = rem && dibujados.find((x) => x.remonte === rem);
    if (!d) return;
    const seg = segmentos(d.puntos);
    const borde = linea(seg, 8 * anchoBase, 0xffffff, true);
    const centro = linea(seg, 3.5 * anchoBase, COLOR_CABLE);
    borde.linea.renderOrder = 5;
    centro.linea.renderOrder = 6;
    resalte = [borde.linea, centro.linea];
    grupo.add(...resalte);
  };
  return { grupo, dibujados, materiales, resaltar };
}
