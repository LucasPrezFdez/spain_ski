// Comprueba que responden los planos oficiales (imagen/PDF) y guarda su tamaño en research/mapas-tamano.json
// Uso: node tools/check-mapas.mjs   (después, node tools/build-estaciones.mjs)
import fs from 'node:fs';
import path from 'node:path';

const raiz = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const est = JSON.parse(fs.readFileSync(path.join(raiz, 'data', 'estaciones.json'), 'utf8'));
const jobs = [];
for (const e of est)
  for (const k of ['imagen', 'pdf']) {
    const u = e.mapa_pistas?.[k];
    if (u) jobs.push([e.id, k, u]);
  }

const out = {};
await Promise.all(
  jobs.map(async ([id, k, u]) => {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 20000);
      const r = await fetch(u, { signal: ctl.signal, headers: { 'User-Agent': 'Mozilla/5.0' } });
      clearTimeout(t);
      const len = +r.headers.get('content-length') || null;
      r.body?.cancel?.();
      (out[id] ??= {})[k] = { estado: r.status, kb: len ? Math.round(len / 1024) : null };
      console.log(r.status, id, k, len ? Math.round(len / 1024) + ' KB' : '');
    } catch (err) {
      (out[id] ??= {})[k] = { estado: 'error', kb: null };
      console.log('ERROR', id, k, err.message);
    }
  }),
);
fs.writeFileSync(path.join(raiz, 'research', 'mapas-tamano.json'), JSON.stringify(out, null, 1));
