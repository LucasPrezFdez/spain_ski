// Geometría sencilla sobre coordenadas [lat, lng] en grados, para distancias de pocos kilómetros
export const R = 6371000;
export const rad = Math.PI / 180;

/** Distancia en metros entre dos puntos [lat, lng] (aproximación equirrectangular, válida a esta escala). */
export function dist(a, b) {
  const x = (b[1] - a[1]) * rad * Math.cos(((a[0] + b[0]) / 2) * rad);
  const y = (b[0] - a[0]) * rad;
  return Math.hypot(x, y) * R;
}

/** Longitud en metros de una línea de puntos [lat, lng]. */
export const longitud = (pts) => pts.reduce((s, p, i) => (i ? s + dist(pts[i - 1], p) : 0), 0);

/** Distancia aproximada en metros del punto p al segmento a-b. */
export function distSegmento(p, a, b) {
  const k = Math.cos(p[0] * rad);
  const ax = (a[1] - p[1]) * k,
    ay = a[0] - p[0],
    bx = (b[1] - p[1]) * k,
    by = b[0] - p[0];
  const dx = bx - ax,
    dy = by - ay,
    l2 = dx * dx + dy * dy;
  let t = l2 ? -(ax * dx + ay * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(ax + t * dx, ay + t * dy) * rad * R;
}

/** ¿Está p dentro del anillo? (regla par-impar) */
export function dentro(p, anillo) {
  let c = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [yi, xi] = anillo[i],
      [yj, xj] = anillo[j];
    if (yi > p[0] !== yj > p[0] && p[1] < ((xj - xi) * (p[0] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** Douglas-Peucker en grados (suficiente a esta escala). */
export function simplificar(pts, tol = 0.00002) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const pila = [[0, pts.length - 1]];
  while (pila.length) {
    const [s, e] = pila.pop();
    let idx = -1,
      md = 0;
    const [ay, ax] = pts[s],
      [by, bx] = pts[e];
    for (let i = s + 1; i < e; i++) {
      const [py, px] = pts[i];
      const dx = bx - ax,
        dy = by - ay,
        l2 = dx * dx + dy * dy;
      let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
      if (d > md) {
        md = d;
        idx = i;
      }
    }
    if (md > tol) {
      keep[idx] = 1;
      pila.push([s, idx], [idx, e]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

/**
 * Proyección métrica local centrada en `origen` [lat, lng]: x hacia el este y y hacia el norte, en metros.
 * Equirrectangular con el coseno de la latitud del origen; en 15 km el error es menor de 1 m.
 */
export function proyeccion(origen) {
  const k = Math.cos(origen[0] * rad);
  const m = rad * R;
  return {
    origen,
    aXY: ([lat, lng]) => [(lng - origen[1]) * k * m, (lat - origen[0]) * m],
    aLatLng: ([x, y]) => [origen[0] + y / m, origen[1] + x / (k * m)],
  };
}
