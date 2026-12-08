// Trazado de pistas y remontes de cada estación (OpenStreetMap), que el mapa 2D pide al hacerse visible
import type { APIRoute, GetStaticPaths } from 'astro';
import { getCollection } from 'astro:content';
import { leerPistas } from '../../lib/datos-pistas.ts';

export const getStaticPaths = (async () => {
  const estaciones = await getCollection('estaciones');
  return estaciones.filter((e) => leerPistas(e.id)).map((e) => ({ params: { id: e.id } }));
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params }) =>
  new Response(JSON.stringify(leerPistas(params.id!)), { headers: { 'Content-Type': 'application/json' } });
