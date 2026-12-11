// Árboles instanciados: abetos y pinos (conos) y hayas sin hoja (tronco y copa gris clara, para no tapar la nieve).
// La lámina ya pinta el bosque visto desde arriba; los árboles le dan volumen al acercarse.
import {
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { altura } from './relieve.ts';
import type { Arbol, Relieve, Suelo } from './tipos.ts';

/** Conífera: dos conos apilados, con la base en z = 0 y 1 m de alto. */
function geometriaConifera() {
  const bajo = new ConeGeometry(0.34, 0.7, 7, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.35 + 0.08);
  const alto = new ConeGeometry(0.24, 0.55, 7, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.72);
  return mergeGeometries([bajo, alto])!;
}
/**
 * Frondosa en invierno: tronco y copa redondeada, más pequeña que la real porque sin hoja se ve a través de ella
 * (una copa maciza en el suelo parecía una piedra). Base en z = 0 y 1 m de alto.
 */
function geometriaFrondosa() {
  const tronco = new CylinderGeometry(0.035, 0.05, 0.42, 4, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.21);
  const copa = new SphereGeometry(0.5, 6, 4).scale(0.8, 0.8, 0.62).translate(0, 0, 0.62);
  return mergeGeometries([tronco, copa])!;
}

/** Árboles de la escena; `maximo` limita cuántos se dibujan (gama baja), repartidos por igual. */
export function crearArboles(
  r: Relieve,
  a: Arbol[],
  maximo = Infinity,
  suelo: Suelo = (x, y) => altura(r, x, y),
): Group {
  const grupo = new Group();
  grupo.name = 'arboles';
  const n = a.length;
  const salto = n > maximo ? n / maximo : 1;
  const elegidos: number[] = [];
  for (let k = 0; k < n; k += salto) elegidos.push(Math.floor(k));
  const porEspecie = [elegidos.filter((i) => a[i]!.especie === 0), elegidos.filter((i) => a[i]!.especie !== 0)];
  const especies = [
    { geo: geometriaConifera(), color: '#325442', alto: 15, ancho: 7 },
    { geo: geometriaFrondosa(), color: '#a3958f', alto: 13, ancho: 8 },
  ];
  const m = new Matrix4(),
    q = new Quaternion(),
    eje = new Vector3(0, 0, 1),
    c = new Color();
  especies.forEach((e, s) => {
    const lista = porEspecie[s]!;
    if (!lista.length) return;
    const mat = new MeshLambertMaterial({ color: '#ffffff' });
    const inst = new InstancedMesh(e.geo, mat, lista.length);
    const base = new Color(e.color);
    lista.forEach((i, k) => {
      const { x, y, escala: esc } = a[i]!;
      // Giro y tono algo distintos en cada árbol, con la posición como semilla
      const semilla = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
      m.compose(
        new Vector3(x, y, suelo(x, y) - 0.6),
        q.setFromAxisAngle(eje, semilla * Math.PI * 2),
        new Vector3(e.ancho * esc, e.ancho * esc, e.alto * esc),
      );
      inst.setMatrixAt(k, m);
      inst.setColorAt(k, c.copy(base).offsetHSL(0, 0, (semilla - 0.5) * 0.08));
    });
    inst.name = s ? 'frondosas' : 'coniferas';
    inst.computeBoundingSphere();
    grupo.add(inst);
  });
  return grupo;
}
