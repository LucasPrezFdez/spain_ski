// Distancias sobre la esfera terrestre

export interface Punto {
  lat: number;
  lng: number;
}

const RADIO_TIERRA_KM = 6371;
const RAD = Math.PI / 180;

/** Distancia en línea recta (fórmula del haversine), en kilómetros. */
export function distKm(a: Punto, b: Punto): number {
  const h =
    Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lng - a.lng) * RAD) / 2) ** 2;
  return 2 * RADIO_TIERRA_KM * Math.asin(Math.sqrt(h));
}

/** Enlace de Google Maps con la ruta en coche desde el origen (o la ubicación si no hay origen). */
export function enlaceRuta(destino: Punto, origen?: Punto | null): string {
  const d = `${destino.lat},${destino.lng}`;
  return origen
    ? `https://www.google.com/maps/dir/?api=1&origin=${origen.lat.toFixed(5)},${origen.lng.toFixed(5)}&destination=${d}`
    : `https://www.google.com/maps/search/?api=1&query=${d}`;
}
