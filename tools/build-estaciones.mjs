// Une research/grupo-*.json en data/estaciones.json y data/estaciones.js
// Uso: node tools/build-estaciones.mjs
import fs from 'node:fs';
import path from 'node:path';
import { forfaitRef } from '../src/lib/precios.ts';
import { slug } from '../src/lib/texto.ts';

const raiz = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const dirRes = path.join(raiz, 'research');
const dirData = path.join(raiz, 'data');
fs.mkdirSync(dirData, { recursive: true });

// Identificadores canónicos (los usa tools/build-pistas.mjs)
const ALIAS = {
  'vallter-2000': 'vallter',
  'espot-esqui': 'espot',
  'boi-taull-resort': 'boi-taull',
  'aramon-formigal-panticosa': 'formigal-panticosa',
  formigal: 'formigal-panticosa',
  'aramon-cerler': 'cerler',
  'aramon-javalambre': 'javalambre',
  'aramon-valdelinares': 'valdelinares',
  'estacion-de-montana-de-manzaneda': 'manzaneda',
  'manzaneda-estacion-de-montana': 'manzaneda',
  'puerto-de-navacerrada': 'navacerrada',
  'valdesqui-madrid': 'valdesqui',
  'sierra-de-bejar-la-covatilla': 'la-covatilla',
  covatilla: 'la-covatilla',
  pinilla: 'la-pinilla',
  'valgrande-pajares-asturias': 'valgrande-pajares',
  pajares: 'valgrande-pajares',
  'alto-campoo-cantabria': 'alto-campoo',
  'vall-de-nuria-ski': 'vall-de-nuria',
  nuria: 'vall-de-nuria',
  'port-aine-resort': 'port-aine',
  tuixent: 'tuixent-la-vansa',
  morredero: 'el-morredero',
  'navafria-esqui-nordico': 'navafria',
};

const grupos = fs
  .readdirSync(dirRes)
  .filter((f) => /^grupo-.*\.json$/.test(f))
  .sort();
const todas = [];
for (const f of grupos) {
  const arr = JSON.parse(fs.readFileSync(path.join(dirRes, f), 'utf8'));
  for (const e of arr) {
    e._origen = f;
    todas.push(e);
  }
}

const tamPath = path.join(dirRes, 'mapas-tamano.json');
const tamanos = fs.existsSync(tamPath) ? JSON.parse(fs.readFileSync(tamPath, 'utf8')) : {};
const overrides = fs.existsSync(path.join(dirRes, 'ajustes.json'))
  ? JSON.parse(fs.readFileSync(path.join(dirRes, 'ajustes.json'), 'utf8'))
  : {};

// Textos para la web, reescritos a partir de las notas de investigación
const textos = fs.existsSync(path.join(dirRes, 'textos.json'))
  ? JSON.parse(fs.readFileSync(path.join(dirRes, 'textos.json'), 'utf8'))
  : {};

// Notas de precio reescritas para la web, alineadas por posición y comprobadas por concepto
const notasPrecios = fs.existsSync(path.join(dirRes, 'notas-precios.json'))
  ? JSON.parse(fs.readFileSync(path.join(dirRes, 'notas-precios.json'), 'utf8'))
  : {};
function aplicarNotasPrecios(e) {
  const n = notasPrecios[e.id];
  if (!n) return;
  for (const k of ['forfait', 'alquiler', 'escuela', 'otros']) {
    const filas = e.precios?.[k] ?? [];
    const nuevas = n[k] ?? [];
    if (nuevas.length !== filas.length || nuevas.some((x, i) => x.concepto !== filas[i].concepto)) {
      console.warn('Notas de precio desalineadas:', e.id, k);
      continue;
    }
    filas.forEach((fila, i) => (fila.nota = nuevas[i].nota ?? ''));
  }
}

const num = (v) => (v === null || v === undefined || v === '' || Number.isNaN(+v) ? null : +v);
// Fecha de los partes que reflejan los campos estado_hoy
const fechaParte = overrides._parte?.fecha ?? null;

const vistas = new Map();
for (const e of todas) {
  let id = slug(e.id || e.nombre);
  id = ALIAS[id] || id;
  e.id = id;
  if (vistas.has(id)) {
    console.warn('Duplicado:', id, 'en', e._origen, 'y', vistas.get(id)._origen);
    continue;
  }
  const aj = overrides[id] || {};
  Object.assign(e, aj.campos || {});
  e.forfait_ref = 'forfait_ref' in aj ? aj.forfait_ref : forfaitRef(e.precios?.forfait ?? []);
  if (e.estado_hoy && fechaParte) e.estado_fecha = fechaParte;
  aplicarNotasPrecios(e);
  if (textos[id]) e.textos = textos[id];
  else console.warn('Sin textos para la web:', id);
  if (e.mapa_pistas)
    for (const k of ['imagen', 'pdf']) {
      const t = tamanos[id]?.[k];
      if (t?.kb) e.mapa_pistas[k + '_kb'] = t.kb;
    }
  if (e.coordenadas) e.coordenadas = { lat: num(e.coordenadas.lat), lng: num(e.coordenadas.lng) };
  if (!e.coordenadas?.lat || !e.coordenadas?.lng) {
    console.warn('Sin coordenadas:', id);
    e.coordenadas = null;
  }
  delete e._origen;
  vistas.set(id, e);
}

const lista = [...vistas.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
fs.writeFileSync(path.join(dirData, 'estaciones.json'), JSON.stringify(lista, null, 1));
fs.writeFileSync(
  path.join(dirData, 'estaciones.js'),
  `// Generado por tools/build-estaciones.mjs: no editar a mano\nwindow.ESTACIONES=${JSON.stringify(lista)};\n`,
);

console.table(
  lista.map((e) => ({
    id: e.id,
    tipo: e.tipo,
    estado: e.estado,
    km: e.km_esquiables,
    cota: e.altitud?.max,
    ref: e.forfait_ref ? `${e.forfait_ref.precio} (${e.forfait_ref.concepto})`.slice(0, 60) : '—',
    temp: e.precios?.temporada,
    n_ff: e.precios?.forfait?.length || 0,
    n_alq: e.precios?.alquiler?.length || 0,
    n_esc: e.precios?.escuela?.length || 0,
    img: e.mapa_pistas?.imagen ? 'sí' : '',
    pdf: e.mapa_pistas?.pdf ? 'sí' : '',
  })),
);
