// Presupuestos de peso tras compilar (npm run build): JavaScript inicial de cada tipo de página, el visor 3D
// (three.js) y la carga inicial de cada escena 3D. Falla si alguno se pasa.
// JS inicial = scripts en línea + módulos de la página + lo que importan de forma estática (no los import()).
// Uso: node tools/presupuestos.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const DIST = path.resolve('dist');
const KB = 1024;
const gz = (buf) => zlib.gzipSync(buf, { level: 9 }).length;

const PAGINAS = [
  { nombre: 'Portada', archivo: 'index.html', max: 15 * KB },
  { nombre: 'Ficha con 3D', archivo: 'estacion/sierra-nevada/index.html', max: 10 * KB },
  { nombre: 'Ficha sin trazado', archivo: 'estacion/linza/index.html', max: 10 * KB },
  { nombre: 'Comparar', archivo: 'comparar/index.html', max: 15 * KB },
];
const VISOR_MAX = 180 * KB;
const ESCENA_MAX = 550 * KB;

/** Módulos que un módulo importa de forma estática (import … from "./x.js" e import "./x.js"). */
function estaticos(archivo) {
  const codigo = fs.readFileSync(archivo, 'utf8');
  const sal = new Set();
  for (const m of codigo.matchAll(/(?:\bfrom\s*|\bimport\s*)["']([^"']+\.js)["']/g))
    sal.add(path.resolve(path.dirname(archivo), m[1]));
  return [...sal];
}
/** Módulos que solo se piden con import() dinámico. */
function dinamicos(archivo) {
  const codigo = fs.readFileSync(archivo, 'utf8');
  return [...codigo.matchAll(/import\(\s*["'`]([^"'`]+\.js)["'`]\s*\)/g)].map((m) =>
    path.resolve(path.dirname(archivo), m[1]),
  );
}

function jsInicial(html) {
  const vistos = new Set();
  const cola = [...html.matchAll(/<script[^>]*type="module"[^>]*src="([^"]+)"/g)].map((m) =>
    path.join(DIST, m[1].replace(/^\//, '')),
  );
  while (cola.length) {
    const a = cola.pop();
    if (vistos.has(a) || !fs.existsSync(a)) continue;
    vistos.add(a);
    cola.push(...estaticos(a));
  }
  const enLinea = [...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g)]
    .map((m) => m[1])
    .join('\n');
  const bytes = gz(Buffer.concat([...[...vistos].map((a) => fs.readFileSync(a)), Buffer.from(enLinea)]));
  return { bytes, modulos: vistos };
}

const fallos = [];
const filas = [];
const fmt = (b) => `${(b / KB).toFixed(1)} KB`;

for (const p of PAGINAS) {
  const ruta = path.join(DIST, p.archivo);
  if (!fs.existsSync(ruta)) {
    fallos.push(`${p.nombre}: no existe ${p.archivo}`);
    continue;
  }
  const { bytes, modulos } = jsInicial(fs.readFileSync(ruta, 'utf8'));
  filas.push({ comprobación: `JS inicial · ${p.nombre}`, peso: fmt(bytes), máximo: fmt(p.max) });
  if (bytes > p.max) fallos.push(`${p.nombre}: ${fmt(bytes)} de JS inicial (máximo ${fmt(p.max)})`);
  if ([...modulos].some((m) => /[\\/]visor\.[\w-]+\.js$/.test(m)))
    fallos.push(`${p.nombre}: el visor 3D se carga de entrada y debería pedirse con import()`);
}

// El visor: el módulo que se pide con import() desde el arranque, con todo lo que importa
const astro = path.join(DIST, '_astro');
const arranque = fs.readdirSync(astro).find((f) => f.startsWith('Visor3D.astro') && f.endsWith('.js'));
if (!arranque) fallos.push('No se encuentra el arranque del visor 3D');
else {
  const entrada = dinamicos(path.join(astro, arranque)).find((d) => /[\\/]visor\.[\w-]+\.js$/.test(d));
  if (!entrada) fallos.push('El visor 3D no se pide con import()');
  else {
    const vistos = new Set();
    const cola = [entrada];
    while (cola.length) {
      const a = cola.pop();
      if (vistos.has(a)) continue;
      vistos.add(a);
      cola.push(...estaticos(a));
    }
    const bytes = gz(Buffer.concat([...vistos].map((a) => fs.readFileSync(a))));
    filas.push({ comprobación: 'Visor 3D (three.js)', peso: fmt(bytes), máximo: fmt(VISOR_MAX) });
    if (bytes > VISOR_MAX) fallos.push(`Visor 3D: ${fmt(bytes)} (máximo ${fmt(VISOR_MAX)})`);
  }
}

// Escenas 3D: relieve + lámina pequeña + vectores (gzip, como los sirve Cloudflare) + árboles
const dir3d = path.join(DIST, '3d');
let escenas = 0,
  mayor = { id: '', bytes: 0 };
for (const f of fs.existsSync(dir3d) ? fs.readdirSync(dir3d) : []) {
  if (!f.endsWith('.json') || f === 'posteres.json') continue;
  const m = JSON.parse(fs.readFileSync(path.join(dir3d, f), 'utf8'));
  for (const e of m.escenas) {
    const leer = (url) => fs.readFileSync(path.join(DIST, url.replace(/^\//, '')));
    const a = e.archivos;
    const bytes = leer(a.relieve).length + leer(a.laminaPequena).length + gz(leer(a.vectores)) + leer(a.arboles).length;
    escenas++;
    if (bytes > mayor.bytes) mayor = { id: e.id, bytes };
    if (bytes > ESCENA_MAX) fallos.push(`Escena ${e.id}: ${fmt(bytes)} de carga inicial (máximo ${fmt(ESCENA_MAX)})`);
  }
}
filas.push({
  comprobación: `Escena 3D más pesada (${mayor.id}, de ${escenas})`,
  peso: fmt(mayor.bytes),
  máximo: fmt(ESCENA_MAX),
});

console.table(filas);
if (fallos.length) {
  console.error(`Fuera de presupuesto:\n- ${fallos.join('\n- ')}`);
  process.exit(1);
}
console.log('Todo dentro de presupuesto');
