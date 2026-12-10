// Pósteres del visor 3D: una captura de cada estación con ?captura=1, en Chromium con SwiftShader (sin GPU), igual
// en cualquier equipo. Deja en public/3d/posteres/ dos imágenes por estación, con hash en el nombre:
//   <estación>-og.<h>.jpg     1200 × 630, la imagen al compartir la página (Open Graph)
//   <estación>-800.<h>.webp   800 × 420, la reserva del visor mientras carga o sin WebGL
// y el índice public/3d/posteres.json. Se generan en local y van al repositorio: Cloudflare compila sin GPU ni red.
// Necesita la web compilada (npm run build); levanta su propio `astro preview` salvo que se le pase --url.
// Uso: node tools/3d/posteres.mjs [estación…] [--url http://localhost:4330]
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { leerJSON, ruta } from './comun.mjs';

const ANCHO = 1200,
  ALTO = 630;
const args = process.argv.slice(2);
const iUrl = args.indexOf('--url');
let base = iUrl >= 0 ? args[iUrl + 1] : null;
const pedidas = args.filter((a, i) => !a.startsWith('--') && (iUrl < 0 || i !== iUrl + 1));

const dir3d = ruta('public', '3d');
const todas = fs
  .readdirSync(dir3d)
  .filter((f) => f.endsWith('.json') && f !== 'posteres.json')
  .map((f) => f.replace(/\.json$/, ''));
const estaciones = pedidas.length ? pedidas : todas;
const sobran = estaciones.filter((e) => !todas.includes(e));
if (sobran.length) throw new Error(`Sin recursos 3D: ${sobran.join(', ')}`);
if (!fs.existsSync(ruta('dist', 'estacion'))) throw new Error('Falta la web compilada: npm run build');

// Servidor propio si no se indica otro
let servidor = null;
if (!base) {
  const puerto = 4331;
  base = `http://localhost:${puerto}`;
  servidor = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['astro', 'preview', '--port', String(puerto)], {
    cwd: ruta(),
    stdio: 'ignore',
    shell: process.platform === 'win32',
  });
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {
      /* aún no está */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
}

const dirPosteres = path.join(dir3d, 'posteres');
fs.mkdirSync(dirPosteres, { recursive: true });
const archivoIndice = path.join(dir3d, 'posteres.json');
const indice = fs.existsSync(archivoIndice) ? leerJSON(archivoIndice) : {};
const hash = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 10);

const nav = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const pagina = await nav.newPage({ viewport: { width: ANCHO, height: ALTO }, deviceScaleFactor: 1 });
const fallos = [];
try {
  for (const id of estaciones) {
    const t0 = Date.now();
    try {
      await pagina.goto(`${base}/estacion/${id}/?captura=1`, { waitUntil: 'load' });
      await pagina.waitForFunction(() => document.querySelector('visor-3d')?.dataset.listo === '1', null, {
        timeout: 120_000,
      });
      // Las fuentes de las etiquetas, ya cargadas y medidas
      await pagina.evaluate(() => document.fonts.ready);
      await pagina.waitForTimeout(300);
      const png = await pagina.screenshot({ type: 'png' });
      const og = await sharp(png).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
      const reserva = await sharp(png).resize(800, 420).webp({ quality: 78 }).toBuffer();
      for (const viejo of Object.values(indice[id] ?? {})) fs.rmSync(path.join(ruta('public'), viejo), { force: true });
      const guardar = (nombre, ext, buf) => {
        const archivo = `${id}-${nombre}.${hash(buf)}.${ext}`;
        fs.writeFileSync(path.join(dirPosteres, archivo), buf);
        return `/3d/posteres/${archivo}`;
      };
      indice[id] = { og: guardar('og', 'jpg', og), reserva: guardar('800', 'webp', reserva) };
      console.log(
        `${id}: ${Math.round(og.length / 1024)} + ${Math.round(reserva.length / 1024)} KB (${Date.now() - t0} ms)`,
      );
    } catch (e) {
      fallos.push(id);
      console.error(`${id}: ${e.message.split('\n')[0]}`);
    }
  }
} finally {
  await nav.close();
  if (servidor) {
    // En Windows, kill() cierra el cmd.exe intermedio pero no el Node de Astro: se para por su propia orden
    servidor.kill();
    spawnSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['astro', 'preview', 'stop'], {
      cwd: ruta(),
      stdio: 'ignore',
      shell: process.platform === 'win32',
    });
  }
  const ordenado = Object.fromEntries(Object.entries(indice).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(archivoIndice, JSON.stringify(ordenado, null, 1) + '\n');
}
if (fallos.length) {
  console.error(`Sin póster: ${fallos.join(', ')}`);
  process.exit(1);
}
