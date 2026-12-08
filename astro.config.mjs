// Configuración de Astro: sitio estático, una carpeta por página (/estacion/<id>/)
import { defineConfig } from 'astro/config';

export default defineConfig({
  // Provisional hasta crear el proyecto en Cloudflare Pages o tener dominio propio
  site: process.env.SITIO_URL ?? 'https://estaciones-esqui.pages.dev',
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory' },
});
