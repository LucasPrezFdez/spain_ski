// Configuración de Astro: sitio estático, una carpeta por página (/estacion/<id>/)
import sitemap from '@astrojs/sitemap';
import { defineConfig, fontProviders } from 'astro/config';

// Fuentes autoalojadas desde los paquetes de Fontsource (sin red al compilar), solo el subconjunto latino:
// cubre castellano, catalán (incluida la ela geminada), gallego y euskera.
// Astro genera @font-face, precargas y fuentes de reserva con métricas ajustadas (sin saltos de texto).
const variantes = (paquete, archivo, pesos) =>
  pesos.map((peso) => ({
    weight: peso,
    style: 'normal',
    src: [`@fontsource/${paquete}/files/${archivo}-latin-${peso}-normal.woff2`],
  }));

export default defineConfig({
  // Provisional hasta tener dominio propio
  site: process.env.SITIO_URL ?? 'https://estaciones-esqui.pages.dev',
  output: 'static',
  // `true` explícito: el valor por defecto de Astro 7 quita los saltos de línea entre una expresión o un enlace
  // y el texto siguiente («13de esquí»). tools/comprobar-espacios.mjs lo vigila tras compilar.
  compressHTML: true,
  // El sistema de diseño es interno: fuera del mapa del sitio
  integrations: [sitemap({ filter: (pagina) => !new URL(pagina).pathname.startsWith('/sistema/') })],
  trailingSlash: 'always',
  build: { format: 'directory' },
  fonts: [
    {
      provider: fontProviders.local(),
      name: 'Barlow',
      cssVariable: '--fuente-texto',
      fallbacks: ['system-ui', 'Segoe UI', 'sans-serif'],
      options: { variants: variantes('barlow', 'barlow', [400, 500, 600, 700]) },
    },
    {
      provider: fontProviders.local(),
      name: 'Barlow Condensed',
      cssVariable: '--fuente-rotulo',
      fallbacks: ['Arial Narrow', 'sans-serif'],
      options: { variants: variantes('barlow-condensed', 'barlow-condensed', [600, 700, 800]) },
    },
  ],
});
