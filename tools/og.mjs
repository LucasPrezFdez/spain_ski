// Genera public/og.png (1200×630), la imagen por defecto al compartir la web en redes.
// Se dibuja en HTML con las fuentes del sitio y se fotografía con Chromium (Playwright).
// Uso: node tools/og.mjs
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const fuente = (paquete, archivo, peso) =>
  `@font-face{font-family:'${paquete}';font-weight:${peso};src:url(data:font/woff2;base64,${readFileSync(
    `node_modules/@fontsource/${archivo}/files/${archivo}-latin-${peso}-normal.woff2`,
  ).toString('base64')}) format('woff2')}`;
const estaciones = JSON.parse(readFileSync('data/estaciones.json', 'utf8')).length;

const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><style>
${fuente('Barlow Condensed', 'barlow-condensed', 800)}
${fuente('Barlow', 'barlow', 500)}
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;background:#1557c0;color:#fff;font-family:Barlow;position:relative;overflow:hidden}
.marca{position:absolute;left:80px;top:72px;display:flex;align-items:center;gap:20px;font:500 30px Barlow;opacity:.9}
h1{position:absolute;left:80px;top:170px;width:900px;font:800 112px/0.95 'Barlow Condensed';letter-spacing:-1px}
p{position:absolute;left:80px;top:430px;font:500 34px Barlow;opacity:.9}
svg.monte{position:absolute;right:-40px;bottom:-10px;width:620px;opacity:.16}
</style></head><body>
<div class="marca"><svg width="56" height="56" viewBox="0 0 64 64"><path d="M4 54 24 20l8 12 8-14 20 36z" fill="#fff"/><path d="M24 20l-5 8.5 5-2 4 3zM40 18l-4.6 8 4.6-2 4.5 3z" fill="#1f6fe0"/></svg>${estaciones} estaciones</div>
<h1>Estaciones de esquí de España</h1>
<p>Cuáles abren hoy, el forfait y las pistas de cada una</p>
<svg class="monte" viewBox="0 0 64 40"><path d="M0 40 22 6l8 12 8-14 26 36z" fill="#fff"/></svg>
</body></html>`;

const nav = await chromium.launch();
const pagina = await nav.newPage({ viewport: { width: 1200, height: 630 } });
await pagina.setContent(html);
await pagina.evaluate(() => document.fonts.ready);
await pagina.screenshot({ path: 'public/og.png' });
await nav.close();
console.log('public/og.png');
