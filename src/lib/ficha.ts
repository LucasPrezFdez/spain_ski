// Utilidades de la ficha de una estación: cercanas, textos para buscadores y datos estructurados.
import { distKm, type Punto } from './distancia.ts';
import type { Estacion } from './esquema.ts';
import { fmtE, fmtKmPistas, fmtN } from './formato.ts';
import { comparable } from './precios.ts';

/** Las n estaciones más cercanas que siguen en activo, con su distancia en línea recta */
export function cercanas(e: Estacion, todas: readonly Estacion[], n = 4): { e: Estacion; km: number }[] {
  return todas
    .filter((x) => x.id !== e.id && x.estado !== 'cerrada')
    .map((x) => ({ e: x, km: distKm(e.coordenadas, x.coordenadas) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, n);
}

export const TEXTO_CONFIANZA: Record<Estacion['confianza'], string> = {
  alta: 'Los datos principales están comprobados en la web oficial de la estación.',
  media: 'Parte de los datos no aparecen en la web oficial y salen de otras fuentes.',
  baja: 'La estación publica poca información: tómalos como orientativos.',
};

/** Descripción para buscadores y redes (≈160 caracteres) */
export function descripcionFicha(e: Estacion): string {
  const lugar = e.localidad === e.provincia ? e.provincia : `${e.localidad.replace(/ \(.*\)$/, '')}, ${e.provincia}`;
  if (e.estado === 'cerrada')
    return `${e.nombre} (${lugar}): estación cerrada. Su historia y las estaciones activas más cercanas.`;
  const partes: string[] = [];
  if (e.km_esquiables != null)
    partes.push(`${fmtKmPistas(e.km_esquiables)} km ${e.tipo === 'nordica' ? 'de circuitos' : 'de pistas'}`);
  if (e.altitud.max != null) partes.push(`cota máxima de ${fmtN(e.altitud.max)} m`);
  if (comparable(e)) partes.push(`forfait de día a ${fmtE(e.forfait_ref!.precio)}`);
  const corta = 'Si abre hoy, precios y cómo llegar.';
  const cola = e.mapa_pistas.imagen ? 'Si abre hoy, precios, plano de pistas y cómo llegar.' : corta;
  // Con nombres largos se quitan datos (primero la cota) hasta que quepa
  const intentos = [partes, partes.filter((p) => !p.startsWith('cota')), partes.slice(0, 1), []];
  for (const datos of intentos) {
    for (const final of [cola, corta]) {
      const texto = `${e.nombre} (${lugar})${datos.length ? ': ' + datos.join(', ') : ''}. ${final}`;
      if (texto.length <= 165) return texto;
    }
  }
  return `${e.nombre} (${lugar}). ${corta}`;
}

/** Datos estructurados schema.org de la estación y de sus migas */
export function jsonldFicha(
  e: Estacion,
  url: URL,
  migas: { nombre: string; url: URL }[],
  /** Póster del mapa 3D, si lo hay */
  imagen?: URL,
): Record<string, unknown>[] {
  const estacion: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'SkiResort',
    name: e.nombre,
    url: url.href,
    address: {
      '@type': 'PostalAddress',
      addressLocality: e.localidad,
      addressRegion: e.provincia,
      addressCountry: 'ES',
    },
    geo: { '@type': 'GeoCoordinates', latitude: e.coordenadas.lat, longitude: e.coordenadas.lng },
  };
  if (e.contacto.web) estacion.sameAs = [e.contacto.web];
  if (e.contacto.telefono) estacion.telephone = e.contacto.telefono;
  if (comparable(e)) estacion.priceRange = fmtE(e.forfait_ref!.precio);
  if (imagen) estacion.image = imagen.href;
  return [estacion, jsonldMigas(migas)];
}

/** Migas de pan en schema.org */
export function jsonldMigas(migas: { nombre: string; url: URL }[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: migas.map((m, i) => ({ '@type': 'ListItem', position: i + 1, name: m.nombre, item: m.url.href })),
  };
}

/** Nombre del sitio web a partir de su dirección («candanchu.com») */
export function dominio(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Ciudades para «Cómo llegar»: las más cercanas y, si no salen entre ellas, Madrid y Barcelona; de cerca a lejos */
export function ciudadesCercanas(
  destino: Punto,
  ciudades: readonly { n: string; lat: number; lng: number }[],
  n = 4,
  fijas: readonly string[] = ['Madrid', 'Barcelona'],
): { nombre: string; km: number }[] {
  const todas = ciudades.map((c) => ({ nombre: c.n, km: distKm(destino, c) })).sort((a, b) => a.km - b.km);
  const elegidas = todas.slice(0, n);
  for (const f of fijas) {
    const c = todas.find((x) => x.nombre === f);
    if (c && !elegidas.includes(c)) elegidas.push(c);
  }
  return elegidas.sort((a, b) => a.km - b.km);
}

/** Estaciones cercanas para el pie de la ficha: las de menos de `radio` km o, si no hay dos, las dos más próximas */
export function cercanasEnRadio(
  e: Estacion,
  todas: readonly Estacion[],
  radio = 150,
): { lista: { e: Estacion; km: number }[]; enRadio: boolean } {
  const candidatas = cercanas(
    e,
    todas.filter((x) => x.tipo !== 'indoor' || e.tipo === 'indoor'),
    6,
  );
  const dentro = candidatas.filter((x) => x.km <= radio).slice(0, 4);
  return dentro.length >= 2 ? { lista: dentro, enRadio: true } : { lista: candidatas.slice(0, 2), enRadio: false };
}
