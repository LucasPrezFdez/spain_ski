// Colecciones de contenido: las estaciones se validan contra el esquema al compilar
import { defineCollection } from 'astro:content';
import { file } from 'astro/loaders';
import { esquemaEstacion } from './lib/esquema.ts';

const estaciones = defineCollection({
  loader: file('data/estaciones.json'),
  schema: esquemaEstacion,
});

export const collections = { estaciones };
