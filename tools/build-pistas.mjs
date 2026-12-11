// Genera data/pistas/<id>.json a partir de un volcado de OpenStreetMap (Overpass)
// Uso: node tools/build-pistas.mjs <osm.json> data/estaciones.json
// Cada estación recibe sus pistas y remontes, listos para el mapa 2D, la lista de la ficha y el visor 3D.
import fs from 'node:fs';
import path from 'node:path';
import { dentro, dist, distSegmento, longitud, simplificar } from './lib/geo.mjs';
import { anillos, fueraDeServicio } from './lib/osm.mjs';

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

// Vías de OSM que la geometría reparte mal: estación a la que pertenecen, o null para dejarlas fuera.
// - Sector de la Tosa: el polígono de La Molina en OSM acaba antes de la cresta y sus remontes y pistas caían en
//   Masella. Son de La Molina la telecabina Cadí-Moixeró (dos tramos, opera FGC), el telesquí de Set Fonts y las
//   pistas que completan su numeración (21 Dues Estacions, 43, 44, 46, 48 y 63). Masella conserva Jumbo Tosa,
//   Tosa y Rasos.
// - Telecabina Benasque–Cerler: municipal, con billete aparte y sin servicio; une dos pueblos, no llega a pistas, y
//   por ella la escena 3D de Cerler medía 9,4 km de lado. Se menciona en el texto de la ficha.
// Si una de estas vías desaparece del volcado (OSM la ha partido o borrado), el guion falla para revisarlo.
const ASIGNACION = {
  47853184: 'la-molina', // TCB Cadí-Moixeró, tramo 1
  589088066: 'la-molina', // Telecabina Cadí-Moixeró, tramo 2
  98002551: 'la-molina', // TQ Set Fonts
  312370632: 'la-molina', // 21 Dues Estacions
  1482300561: 'la-molina', // 21 Dues Estacions
  1482300562: 'la-molina', // Dues Estacions
  1482300564: 'la-molina', // 21 Dues Estacions
  312372627: 'la-molina', // 21 Dues Estacions
  312370651: 'la-molina', // 43 Alpina
  312370654: 'la-molina', // 44 La Coma
  1482300559: 'la-molina', // 46 Barcelona
  206147778: 'la-molina', // 48 Comabella
  312372621: 'la-molina', // 63 Boulevard
  1585573135: 'la-molina', // 63 Boulevard
  1503685096: null, // Telecabina Benasque - Cerler
};
const enVolcado = new Set(osm.elements.map((el) => el.id));
const perdidas = Object.keys(ASIGNACION).filter((id) => !enVolcado.has(Number(id)));
if (perdidas.length) throw new Error(`Vías de ASIGNACION que ya no están en el volcado de OSM: ${perdidas.join(', ')}`);

const ids = new Set(estaciones.map((e) => e.id));
// Zonas: polígonos OSM conocidos + círculo alrededor de las coordenadas de la estación
const zonas = [];
for (const el of osm.elements) {
  const t = el.tags || {};
  if (t.landuse !== 'winter_sports') continue;
  const id = ZONAS[t.name];
  if (!id || !ids.has(id)) continue;
  const rings = anillos(el).filter((r) => r.length >= 4);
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
  for (const z of zonas) if (z.rings && z.rings.some((r) => dentro(p, r))) return z.id;
  let best = null,
    bd = Infinity;
  for (const z of zonas) {
    let d;
    if (z.rings) {
      d = Infinity;
      for (const r of z.rings) for (let i = 1; i < r.length; i++) d = Math.min(d, distSegmento(p, r[i - 1], r[i]));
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

const round = (pts) => pts.map(([a, b]) => [+a.toFixed(5), +b.toFixed(5)]);

const DIF = {
  novice: 'verde',
  easy: 'azul',
  intermediate: 'roja',
  advanced: 'negra',
  expert: 'negra',
  extreme: 'negra',
  freeride: 'itinerario',
};

let descartados = 0;

// Etiquetas de remontes (aerialway:*) normalizadas; undefined si no hay dato (no se escribe en el JSON)
const entero = (v) => (/^\d+$/.test(String(v ?? '').trim()) ? Number(v) : undefined);
const si = (v) => (v === 'yes' ? 1 : v === 'no' ? 0 : undefined);
// aerialway:duration va en minutos: «5.3», «7», «5:30» (minutos y segundos) o un rango «8-10» (se toma la
// media); se guarda en segundos
function duracionSeg(v) {
  const texto = String(v ?? '')
    .trim()
    .replace(',', '.');
  const ms = /^(\d+):([0-5]\d)$/.exec(texto);
  if (ms) return Number(ms[1]) * 60 + Number(ms[2]);
  const m = /^(\d+(?:\.\d+)?)(?:\s*-\s*(\d+(?:\.\d+)?))?$/.exec(texto);
  if (!m) return undefined;
  const min = m[2] ? (Number(m[1]) + Number(m[2])) / 2 : Number(m[1]);
  return Math.round(min * 60);
}
// Metros declarados en OSM: «651» o «651 m»
const metros = (v) => {
  const m = /^(\d+(?:\.\d+)?)\s*m?$/.exec(String(v ?? '').trim());
  return m ? Math.round(Number(m[1])) : undefined;
};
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
  const id = el.id in ASIGNACION ? ASIGNACION[el.id] : zonaDe(mid);
  if (!id) continue;
  const c = round(simplificar(pts));
  if (t.aerialway) {
    out[id].remontes.push({
      id: el.id,
      n: t.name || t.ref || '',
      t: t.aerialway,
      c,
      l: Math.round(longitud(pts)),
      cap: entero(t['aerialway:capacity']),
      pl: entero(t['aerialway:occupancy']),
      dur: duracionSeg(t['aerialway:duration']),
      des: si(t['aerialway:detachable']),
      bur: si(t['aerialway:bubble']),
      cal: si(t['aerialway:heating']),
      // Desnivel y longitud que declara OSM (para contrastar con nuestro relieve en tools/3d/check.mjs)
      dif: metros(t['aerialway:difference']),
      lon: metros(t['aerialway:length'] ?? t.length),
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
      l: Math.round(longitud(pts)),
    });
  }
}

// Salida: data/pistas/<id>.json
const resumen = [];
for (const [id, d] of Object.entries(out)) {
  const json = JSON.stringify(d);
  fs.writeFileSync(path.join(outDir, `${id}.json`), json + '\n');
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
console.table(resumen);
console.log(`Descartados por estar fuera de servicio: ${descartados}`);
