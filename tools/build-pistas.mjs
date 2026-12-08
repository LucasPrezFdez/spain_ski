// Genera data/pistas/<id>.js a partir de un volcado de OpenStreetMap (Overpass)
// Uso: node tools/build-pistas.mjs <osm.json> data/estaciones.json
// Cada estación recibe sus pistas y remontes dibujables en Leaflet.
import fs from 'node:fs';
import path from 'node:path';

const [osmPath, estPath] = process.argv.slice(2);
const osm = JSON.parse(fs.readFileSync(osmPath, 'utf8'));
const estaciones = JSON.parse(fs.readFileSync(estPath, 'utf8'));
const outDir = path.join(path.dirname(estPath), 'pistas');
fs.mkdirSync(outDir, { recursive: true });

// Polígonos landuse=winter_sports de OSM → id de estación
const ZONAS = {
  'Estación de Esquí de Manzaneda': 'manzaneda',
  'Estación de Esquí y Montaña de Sierra Nevada': 'sierra-nevada',
  'Estación de esquí Sierra de Béjar - La Covatilla': 'la-covatilla',
  'La Pinilla Estación de Esquí': 'la-pinilla',
  'Estación de Esquí del Morredero': 'el-morredero',
  'Estación de esquí de Leitariegos': 'leitariegos',
  'Estación Invernal Fuentes de Invierno': 'fuentes-de-invierno',
  'Estación Invernal y de Montaña San Isidro (Sector Riopinos)': 'san-isidro',
  'Estación Invernal y de Montaña San Isidro (Sector Cebolledo y Requejines)': 'san-isidro',
  'Estación Invernal y de Montaña San Isidro (Sector Saliencias)': 'san-isidro',
  'Estación esquí Javalambre': 'javalambre',
  'Estación de esquí de Valdelinares': 'valdelinares',
  'Estación de esquí de Valdezcaray': 'valdezcaray',
  'Punto de Nieve Santa Inés': 'santa-ines',
  'Estación de Esquí Aramón Formigal': 'formigal-panticosa',
  'Estación de Esquí Aramón Panticosa': 'formigal-panticosa',
  "Estació d'esquí Port del Comte": 'port-del-comte',
  'Estación de Esquí de Aramón Cerler': 'cerler',
  "Estació d'esquí Boí-Taüll": 'boi-taull',
  'Port Ainé': 'port-aine',
  'Espot Esquí': 'espot',
  'Baqueira/Beret': 'baqueira-beret',
  "Estació d'esquí Tavascan": 'tavascan',
  "Estació d'esquí de Masella": 'masella',
  "Estació d'esquí de la Molina": 'la-molina',
  'Vallter 2000': 'vallter',
  'Estación de Esquí de Valdesquí': 'valdesqui',
  'Centro de esquí nórdico Navafría': 'navafria',
  'Estación Invernal y de Montaña Valgrande-Pajares': 'valgrande-pajares',
  'Estación de Esquí y Montaña Alto Campoo': 'alto-campoo',
  'Estación de Esquí Valle del Sol': 'valle-del-sol',
  'Estación de esquí de Candanchú': 'candanchu',
  'Estación Invernal de Astún': 'astun',
};

const ids = new Set(estaciones.map((e) => e.id));
const R = 6371000,
  rad = Math.PI / 180;
const dist = (a, b) => {
  const x = (b[1] - a[1]) * rad * Math.cos(((a[0] + b[0]) / 2) * rad);
  const y = (b[0] - a[0]) * rad;
  return Math.hypot(x, y) * R;
};
function segDist(p, a, b) {
  // distancia aproximada punto-segmento en metros (proyección local)
  const k = Math.cos(p[0] * rad);
  const ax = (a[1] - p[1]) * k,
    ay = a[0] - p[0],
    bx = (b[1] - p[1]) * k,
    by = b[0] - p[0];
  const dx = bx - ax,
    dy = by - ay,
    l2 = dx * dx + dy * dy;
  let t = l2 ? -(ax * dx + ay * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(ax + t * dx, ay + t * dy) * rad * R;
}
function inside(p, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [yi, xi] = ring[i],
      [yj, xj] = ring[j];
    if (yi > p[0] !== yj > p[0] && p[1] < ((xj - xi) * (p[0] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
// Une los tramos "outer" de una relación multipolígono en anillos cerrados
function stitch(partes) {
  const iguales = (a, b) => a[0] === b[0] && a[1] === b[1];
  const libres = partes.map((p) => p.slice());
  const anillos = [];
  while (libres.length) {
    let ring = libres.shift();
    let crecio = true;
    while (!iguales(ring[0], ring.at(-1)) && crecio) {
      crecio = false;
      for (let i = 0; i < libres.length; i++) {
        const p = libres[i];
        if (iguales(ring.at(-1), p[0])) ring = ring.concat(p.slice(1));
        else if (iguales(ring.at(-1), p.at(-1))) ring = ring.concat(p.slice(0, -1).reverse());
        else if (iguales(ring[0], p.at(-1))) ring = p.concat(ring.slice(1));
        else if (iguales(ring[0], p[0])) ring = p.slice().reverse().concat(ring.slice(1));
        else continue;
        libres.splice(i, 1);
        crecio = true;
        break;
      }
    }
    anillos.push(ring);
  }
  return anillos;
}
const ringsOf = (el) => {
  if (el.type === 'way') return el.geometry ? [el.geometry.map((g) => [g.lat, g.lon])] : [];
  return stitch(
    (el.members || [])
      .filter((m) => m.role !== 'inner' && m.geometry)
      .map((m) => m.geometry.map((g) => [g.lat, g.lon])),
  );
};

// Zonas: polígonos OSM conocidos + círculo alrededor de las coordenadas de la estación
const zonas = [];
for (const el of osm.elements) {
  const t = el.tags || {};
  if (t.landuse !== 'winter_sports') continue;
  const id = ZONAS[t.name];
  if (!id || !ids.has(id)) continue;
  const rings = ringsOf(el).filter((r) => r.length >= 4);
  if (rings.length) zonas.push({ id, rings });
}
for (const e of estaciones) {
  if (!e.coordenadas) continue;
  const conPoligono = zonas.some((z) => z.id === e.id);
  zonas.push({
    id: e.id,
    centro: [e.coordenadas.lat, e.coordenadas.lng],
    radio: conPoligono ? 1500 : e.tipo === 'nordica' ? 6000 : 3500,
  });
  for (const b of e.bases_extra || []) zonas.push({ id: e.id, centro: [b.lat, b.lng], radio: 2500 });
}

function zonaDe(p) {
  for (const z of zonas) if (z.rings && z.rings.some((r) => inside(p, r))) return z.id;
  let best = null,
    bd = Infinity;
  for (const z of zonas) {
    let d;
    if (z.rings) {
      d = Infinity;
      for (const r of z.rings) for (let i = 1; i < r.length; i++) d = Math.min(d, segDist(p, r[i - 1], r[i]));
      if (d > 400) continue;
    } else {
      d = dist(p, z.centro);
      if (d > z.radio) continue;
      d = d * 0.6; // ligera preferencia por las bases declaradas
    }
    if (d < bd) {
      bd = d;
      best = z.id;
    }
  }
  return best;
}

// Douglas-Peucker en grados (suficiente a esta escala)
function simplify(pts, tol = 0.00002) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop();
    let idx = -1,
      md = 0;
    const [ay, ax] = pts[s],
      [by, bx] = pts[e];
    for (let i = s + 1; i < e; i++) {
      const [py, px] = pts[i];
      const dx = bx - ax,
        dy = by - ay,
        l2 = dx * dx + dy * dy;
      let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
      if (d > md) {
        md = d;
        idx = i;
      }
    }
    if (md > tol) {
      keep[idx] = 1;
      stack.push([s, idx], [idx, e]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}
const round = (pts) => pts.map(([a, b]) => [+a.toFixed(5), +b.toFixed(5)]);
const lengthM = (pts) => pts.reduce((s, p, i) => (i ? s + dist(pts[i - 1], p) : 0), 0);

const DIF = {
  novice: 'verde',
  easy: 'azul',
  intermediate: 'roja',
  advanced: 'negra',
  expert: 'negra',
  extreme: 'negra',
  freeride: 'itinerario',
};

// Pistas y remontes abandonados, en desuso, derribados o solo proyectados: no se dibujan
const fueraDeServicio = (t) =>
  ['abandoned', 'disused', 'razed', 'proposed', 'construction'].some((k) => t[k] === 'yes') ||
  /abandonad/i.test(t.description || '');
let descartados = 0;

// Etiquetas de remontes (aerialway:*) normalizadas; undefined si no hay dato (no se escribe en el JSON)
const entero = (v) => (/^\d+$/.test(String(v ?? '').trim()) ? Number(v) : undefined);
const si = (v) => (v === 'yes' ? 1 : v === 'no' ? 0 : undefined);
// aerialway:duration va en minutos: «5.3», «7», o un rango «8-10» (se toma la media); se guarda en segundos
function duracionSeg(v) {
  const m = /^(\d+(?:\.\d+)?)(?:\s*-\s*(\d+(?:\.\d+)?))?$/.exec(
    String(v ?? '')
      .trim()
      .replace(',', '.'),
  );
  if (!m) return undefined;
  const min = m[2] ? (Number(m[1]) + Number(m[2])) / 2 : Number(m[1]);
  return Math.round(min * 60);
}
const out = Object.fromEntries([...ids].map((id) => [id, { pistas: [], remontes: [] }]));

for (const el of osm.elements) {
  const t = el.tags || {};
  if (el.type !== 'way' || !el.geometry || t.landuse) continue;
  if (t['piste:type'] === 'skitour') continue;
  const pts = el.geometry.map((g) => [g.lat, g.lon]);
  if (fueraDeServicio(t)) {
    descartados++;
    continue;
  }
  const mid = pts[Math.floor(pts.length / 2)];
  const id = zonaDe(mid);
  if (!id) continue;
  const c = round(simplify(pts));
  if (t.aerialway) {
    out[id].remontes.push({
      id: el.id,
      n: t.name || t.ref || '',
      t: t.aerialway,
      c,
      l: Math.round(lengthM(pts)),
      cap: entero(t['aerialway:capacity']),
      pl: entero(t['aerialway:occupancy']),
      dur: duracionSeg(t['aerialway:duration']),
      des: si(t['aerialway:detachable']),
      bur: si(t['aerialway:bubble']),
      cal: si(t['aerialway:heating']),
    });
  } else {
    const tipo = t['piste:type'];
    const area =
      t.area === 'yes' ||
      (pts.length > 3 && dist(pts[0], pts.at(-1)) < 1 && tipo === 'downhill' && t.area !== 'no' && !t.name);
    out[id].pistas.push({
      id: el.id,
      n: t['piste:name'] || t.name || t['piste:ref'] || t.ref || '',
      d:
        tipo === 'nordic'
          ? 'nordica'
          : tipo === 'sled'
            ? 'trineo'
            : tipo === 'snow_park'
              ? 'snowpark'
              : DIF[t['piste:difficulty']] || 'sin-dato',
      a: area ? 1 : 0,
      c,
      l: Math.round(lengthM(pts)),
    });
  }
}

// Salida: <id>.json (web nueva) y <id>.js (web antigua, hasta la fase 6). Mismo contenido.
const resumen = [];
for (const [id, d] of Object.entries(out)) {
  const json = JSON.stringify(d);
  fs.writeFileSync(path.join(outDir, `${id}.json`), json + '\n');
  fs.writeFileSync(
    path.join(outDir, `${id}.js`),
    `window.PISTAS=window.PISTAS||{};window.PISTAS[${JSON.stringify(id)}]=${json};\n`,
  );
  const km = d.pistas.filter((p) => !p.a).reduce((s, p) => s + p.l, 0) / 1000;
  resumen.push({
    id,
    pistas: d.pistas.length,
    remontes: d.remontes.length,
    km: +km.toFixed(1),
    kb: +(json.length / 1024).toFixed(1),
  });
}
// Índice ligero: qué estaciones tienen trazado
const indice = Object.fromEntries(resumen.map((r) => [r.id, { pistas: r.pistas, remontes: r.remontes, km: r.km }]));
fs.writeFileSync(path.join(outDir, 'indice.json'), JSON.stringify(indice, null, 1) + '\n');
fs.writeFileSync(path.join(outDir, 'indice.js'), `window.PISTAS_INDICE=${JSON.stringify(indice)};\n`);
console.table(resumen);
console.log(`Descartados por estar fuera de servicio: ${descartados}`);
