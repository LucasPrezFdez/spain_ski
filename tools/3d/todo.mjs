// Todos los pasos 3D, en orden, para las estaciones pedidas (o «pilotos»):
// relieve → entorno → analítica → lámina → salida → comprobaciones. Las escenas (data/escenas.json) se rehacen aparte.
// Uso: npm run 3d -- pilotos   ·   npm run 3d -- baqueira-beret cerler
import { spawnSync } from 'node:child_process';
import { ruta } from './comun.mjs';

const args = process.argv.slice(2);
if (!args.length) {
  console.error('Indica las estaciones o escenas (o «pilotos»); para todas, escribe «todas».');
  process.exit(1);
}
const ids = args.includes('todas') ? [] : args;
for (const paso of ['relieve', 'entorno', 'analitica', 'lamina', 'salida', 'check']) {
  console.log(`\n— ${paso} —`);
  const r = spawnSync(process.execPath, [ruta('tools', '3d', `${paso}.mjs`), ...ids], { stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
