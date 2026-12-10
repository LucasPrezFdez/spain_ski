// Entorno de OpenStreetMap de cada escena: bosque, roca, agua, cortados, carreteras, edificios, refugios, cumbres,
// pilonas de remontes y pueblos. Una consulta a Overpass por escena, en serie y con reintentos; la respuesta cruda
// queda en la caché (research/dem/osm/) y el resultado, recortado al recuadro y simplificado, en
// research/osm/entorno/<escena>.json, que sí va en git para poder rehacer las láminas sin red.
// Uso: node tools/3d/entorno.mjs [estación o escena…] [--forzar]
import fs from 'node:fs';
import path from 'node:path';
import { dist, simplificar } from '../lib/geo.mjs';
import { anillos, overpass } from '../lib/osm.mjs';
import { argumentos, CACHE, escenas, escribirJSON, ruta } from './comun.mjs';

/** Margen (en grados, unos 300 m) alrededor del recuadro de la escena para no cortar en seco en el borde. */
const MARGEN = 0.003;

const consulta = ([
  s,
  w,
  n,
  e,
]) => `[out:json][timeout:180][bbox:${s - MARGEN},${w - MARGEN},${n + MARGEN},${e + MARGEN}];
(
  nwr["natural"~"^(wood|scrub|heath|bare_rock|scree|shingle|glacier|water|wetland)$"];
  nwr["landuse"~"^(forest|reservoir|basin)$"];
  way["natural"~"^(cliff|ridge|arete)$"];
  way["waterway"~"^(river|stream)$"];
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|service|track)$"];
  nwr["building"];
  nwr["amenity"~"^(parking|shelter)$"];
  nwr["tourism"~"^(alpine_hut|wilderness_hut)$"];
  node["natural"~"^(peak|saddle)$"];
  node["aerialway"~"^(pylon|station)$"];
  way["aerialway"="station"];
  node["place"~"^(town|village|hamlet)$"];
);
out geom qt;`;

const r5 = ([a, b]) => [Math.round(a * 1e5) / 1e5, Math.round(b * 1e5) / 1e5];
const limpia = (pts) => simplificar(pts, 0.00001).map(r5);

/** Recorta un anillo al rectángulo [s, w, n, e] (Sutherland-Hodgman); los lados que caen en el borde no importan al pintar. */
function recortarAnillo(anillo, [s, w, n, e]) {
  const bordes = [
    [(p) => p[0] >= s, (a, b) => [s, a[1] + ((b[1] - a[1]) * (s - a[0])) / (b[0] - a[0])]],
    [(p) => p[0] <= n, (a, b) => [n, a[1] + ((b[1] - a[1]) * (n - a[0])) / (b[0] - a[0])]],
    [(p) => p[1] >= w, (a, b) => [a[0] + ((b[0] - a[0]) * (w - a[1])) / (b[1] - a[1]), w]],
    [(p) => p[1] <= e, (a, b) => [a[0] + ((b[0] - a[0]) * (e - a[1])) / (b[1] - a[1]), e]],
  ];
  let pts = anillo;
  for (const [dentro, corte] of bordes) {
    if (!pts.length) break;
    const sal = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i],
        b = pts[(i + 1) % pts.length];
      if (dentro(a)) {
        sal.push(a);
        if (!dentro(b)) sal.push(corte(a, b));
      } else if (dentro(b)) sal.push(corte(a, b));
    }
    pts = sal;
  }
  return pts.length >= 3 ? pts : null;
}

/** Recorta una línea al rectángulo; devuelve los trozos que quedan dentro. */
function recortarLinea(linea, [s, w, n, e]) {
  const dentro = (p) => p[0] >= s && p[0] <= n && p[1] >= w && p[1] <= e;
  const trozos = [];
  let actual = [];
  for (let i = 0; i < linea.length; i++) {
    const p = linea[i];
    if (dentro(p)) actual.push(p);
    else {
      // Basta con cortar donde sale: el margen de la consulta evita que se note el corte
      if (actual.length) actual.push(p);
      if (actual.length >= 2) trozos.push(actual);
      actual = [];
      if (i + 1 < linea.length && dentro(linea[i + 1])) actual.push(p);
    }
  }
  if (actual.length >= 2) trozos.push(actual);
  return trozos;
}

const numero = (v) => {
  const m = /^-?\d+(?:[.,]\d+)?/.exec(String(v ?? '').trim());
  return m ? Number(m[0].replace(',', '.')) : undefined;
};
const centroide = (anillo) => {
  let x = 0,
    y = 0;
  for (const [a, b] of anillo) {
    x += a;
    y += b;
  }
  return [x / anillo.length, y / anillo.length];
};

function clasificar(osm, caja) {
  const sal = {
    bosque: [],
    matorral: [],
    roca: [],
    canchal: [],
    glaciar: [],
    agua: [],
    humedal: [],
    rios: [],
    cortados: [],
    crestas: [],
    carreteras: [],
    edificios: [],
    aparcamientos: [],
    refugios: [],
    cumbres: [],
    collados: [],
    pilonas: [],
    estacionesRemonte: [],
    pueblos: [],
  };
  // De una relación grande (un río que sigue valle abajo) Overpass solo da los miembros que tocan el recuadro: los
  // tramos no llegan a cerrar el anillo, y cerrarlo con una recta pintaría medio recuadro. Esos anillos se descartan
  const anillosCerrados = (el, rol) => {
    const todos = anillos(el, rol);
    const cerrados = todos.filter((a) => a.length > 3 && dist(a[0], a.at(-1)) < 0.5);
    if (cerrados.length < todos.length)
      console.log(`  ${el.type} ${el.id} ${el.tags?.name ?? ''}: ${todos.length - cerrados.length} tramos sin cerrar`);
    return cerrados;
  };
  const poligono = (el) => {
    const fuera = anillosCerrados(el, 'outer')
      .map((a) => recortarAnillo(a, caja))
      .filter(Boolean)
      .map(limpia)
      .filter((a) => a.length >= 3);
    if (!fuera.length) return null;
    const huecos = anillosCerrados(el, 'inner')
      .map((a) => recortarAnillo(a, caja))
      .filter(Boolean)
      .map(limpia)
      .filter((a) => a.length >= 3);
    return huecos.length ? { exterior: fuera, huecos } : { exterior: fuera };
  };
  const cerrada = (el) =>
    el.type === 'relation' ||
    (el.geometry &&
      el.geometry.length > 3 &&
      dist(...[el.geometry[0], el.geometry.at(-1)].map((g) => [g.lat, g.lon])) < 0.5);

  /** Añade a `lista` el polígono de `el` si es un área cerrada que entra en el recuadro. */
  const meter = (lista, el, extra = {}) => {
    const p = cerrada(el) ? poligono(el) : null;
    if (p) lista.push({ ...p, ...extra });
  };

  for (const el of osm.elements) {
    const t = el.tags || {};
    const punto = el.type === 'node' ? r5([el.lat, el.lon]) : null;
    const linea = el.type === 'way' && el.geometry ? el.geometry.map((g) => [g.lat, g.lon]) : null;
    // Lo que va bajo tierra no se pinta (el túnel de Somport cruzaba Candanchú en línea recta). Las alcantarillas
    // sí, para que los arroyos no se corten al pasar bajo cada pista
    const subterraneo = t.tunnel && !['no', 'culvert'].includes(t.tunnel);

    if (t.natural === 'wood' || t.landuse === 'forest') {
      if (!cerrada(el)) continue;
      const p = poligono(el);
      // Hojas: needleleaved (coníferas), broadleaved (frondosas, sin hoja en invierno) o mixed
      if (p) sal.bosque.push({ ...p, hoja: t.leaf_type || undefined });
    } else if (['scrub', 'heath'].includes(t.natural)) {
      meter(sal.matorral, el);
    } else if (t.natural === 'bare_rock') {
      meter(sal.roca, el);
    } else if (t.natural === 'scree' || t.natural === 'shingle') {
      meter(sal.canchal, el);
    } else if (t.natural === 'glacier') {
      meter(sal.glaciar, el);
    } else if (t.natural === 'water' || t.landuse === 'reservoir' || t.landuse === 'basin') {
      meter(sal.agua, el, { nombre: t.name || undefined });
    } else if (t.natural === 'wetland') {
      meter(sal.humedal, el);
    } else if (t.waterway && linea) {
      if (subterraneo) continue;
      for (const c of recortarLinea(linea, caja)) sal.rios.push({ tipo: t.waterway, c: limpia(c) });
    } else if (t.natural === 'cliff' && linea) {
      for (const c of recortarLinea(linea, caja)) sal.cortados.push(limpia(c));
    } else if ((t.natural === 'ridge' || t.natural === 'arete') && linea) {
      for (const c of recortarLinea(linea, caja)) sal.crestas.push({ nombre: t.name || undefined, c: limpia(c) });
    } else if (t.highway && linea) {
      if (t.area === 'yes' || subterraneo) continue;
      for (const c of recortarLinea(linea, caja))
        sal.carreteras.push({ tipo: t.highway, nombre: t.name || t.ref || undefined, c: limpia(c) });
    } else if (t.building && el.type !== 'node') {
      if (!cerrada(el)) continue;
      const p = poligono(el);
      if (!p) continue;
      const niveles = numero(t['building:levels']);
      sal.edificios.push({
        ...p,
        tipo: t.building,
        // Altura en metros: la etiquetada o, si no, 3 m por planta más el tejado
        alto: numero(t.height) ?? (niveles ? niveles * 3 + 2 : undefined),
        nombre: t.name || undefined,
      });
    } else if (t.amenity === 'parking') {
      if (el.type !== 'node') meter(sal.aparcamientos, el);
    } else if (t.tourism === 'alpine_hut' || t.tourism === 'wilderness_hut' || t.amenity === 'shelter') {
      const p = punto ?? (linea ? r5(centroide(linea)) : null);
      if (p) sal.refugios.push({ p, tipo: t.tourism || t.amenity, nombre: t.name || undefined, ele: numero(t.ele) });
    } else if (t.natural === 'peak' && punto) {
      sal.cumbres.push({ p: punto, nombre: t.name || undefined, ele: numero(t.ele) });
    } else if (t.natural === 'saddle' && punto) {
      if (t.name) sal.collados.push({ p: punto, nombre: t.name, ele: numero(t.ele) });
    } else if (t.aerialway === 'pylon' && punto) {
      sal.pilonas.push({ p: punto, alto: numero(t.height) });
    } else if (t.aerialway === 'station') {
      const p = punto ?? (linea ? r5(centroide(linea)) : null);
      if (p) sal.estacionesRemonte.push({ p, nombre: t.name || undefined });
    } else if (t.place && punto && t.name) {
      sal.pueblos.push({ p: punto, nombre: t.name, tipo: t.place });
    }
  }
  return sal;
}

const forzar = process.argv.includes('--forzar');
const ids = argumentos().filter((a) => !a.startsWith('--'));
const resumen = [];
for (const esc of escenas(ids)) {
  console.log(`Entorno de ${esc.id}…`);
  const archivoCrudo = path.join(CACHE, 'osm', `${esc.id}.json`);
  const crudo = await overpass(consulta(esc.bbox), archivoCrudo, { forzar, vacioValido: true });
  const [s, w, n, e] = esc.bbox;
  const entorno = clasificar(crudo, [s - MARGEN, w - MARGEN, n + MARGEN, e + MARGEN]);
  const archivo = ruta('research', 'osm', 'entorno', `${esc.id}.json`);
  // Fecha de la descarga (la de la copia guardada, si se rehace sin red), no la de hoy
  const fecha = fs.statSync(archivoCrudo).mtime.toISOString().slice(0, 10);
  escribirJSON(archivo, { escena: esc.id, consulta: fecha, ...entorno });
  resumen.push({
    escena: esc.id,
    ...Object.fromEntries(Object.entries(entorno).map(([k, v]) => [k, v.length])),
  });
}
console.table(resumen);
