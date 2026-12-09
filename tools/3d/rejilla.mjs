// Operaciones sobre rejillas Float32 de ancho `nx` y alto `ny` (filas de sur a norte)

/** Desenfoque de caja separable de radio r (en celdas), con los bordes repetidos. */
function caja(datos, nx, ny, r) {
  if (r < 1) return datos;
  const tmp = new Float32Array(datos.length);
  const out = new Float32Array(datos.length);
  const n = 2 * r + 1;
  for (let j = 0; j < ny; j++) {
    const fila = j * nx;
    let s = 0;
    for (let k = -r; k <= r; k++) s += datos[fila + Math.min(Math.max(k, 0), nx - 1)];
    for (let i = 0; i < nx; i++) {
      tmp[fila + i] = s / n;
      s += datos[fila + Math.min(i + r + 1, nx - 1)] - datos[fila + Math.max(i - r, 0)];
    }
  }
  for (let i = 0; i < nx; i++) {
    let s = 0;
    for (let k = -r; k <= r; k++) s += tmp[Math.min(Math.max(k, 0), ny - 1) * nx + i];
    for (let j = 0; j < ny; j++) {
      out[j * nx + i] = s / n;
      s += tmp[Math.min(j + r + 1, ny - 1) * nx + i] - tmp[Math.max(j - r, 0) * nx + i];
    }
  }
  return out;
}

/** Desenfoque gaussiano aproximado con tres cajas; sigma en celdas. */
export function gauss(datos, nx, ny, sigma) {
  if (sigma < 0.5) return datos;
  // Radios de las tres cajas para la sigma pedida (Kovesi, «Fast almost-Gaussian filtering»)
  const ideal = Math.sqrt((12 * sigma * sigma) / 3 + 1);
  let wl = Math.floor(ideal);
  if (wl % 2 === 0) wl--;
  const wu = wl + 2;
  const m = Math.round((12 * sigma * sigma - 3 * wl * wl - 12 * wl - 9) / (-4 * wl - 4));
  let d = datos;
  for (let k = 0; k < 3; k++) d = caja(d, nx, ny, ((k < m ? wl : wu) - 1) / 2);
  return d;
}

/** Pendiente (tangente) en cada celda por diferencias centradas; `celda` en metros. */
export function pendiente(datos, nx, ny, celda) {
  const out = new Float32Array(datos.length);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const a = datos[j * nx + Math.max(i - 1, 0)],
        b = datos[j * nx + Math.min(i + 1, nx - 1)];
      const c = datos[Math.max(j - 1, 0) * nx + i],
        d = datos[Math.min(j + 1, ny - 1) * nx + i];
      const gx = (b - a) / ((Math.min(i + 1, nx - 1) - Math.max(i - 1, 0)) * celda);
      const gy = (d - c) / ((Math.min(j + 1, ny - 1) - Math.max(j - 1, 0)) * celda);
      out[j * nx + i] = Math.hypot(gx, gy);
    }
  return out;
}

/** Distancia (en celdas, chaflán 3-4) de cada celda a la más cercana marcada en `semilla`. */
export function distancia(semilla, nx, ny) {
  const INF = 1e9;
  const d = new Float32Array(nx * ny);
  for (let k = 0; k < d.length; k++) d[k] = semilla[k] ? 0 : INF;
  const prueba = (k, i2, j2, coste) => {
    if (i2 < 0 || j2 < 0 || i2 >= nx || j2 >= ny) return;
    const v = d[j2 * nx + i2] + coste;
    if (v < d[k]) d[k] = v;
  };
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      prueba(k, i - 1, j, 3);
      prueba(k, i, j - 1, 3);
      prueba(k, i - 1, j - 1, 4);
      prueba(k, i + 1, j - 1, 4);
    }
  for (let j = ny - 1; j >= 0; j--)
    for (let i = nx - 1; i >= 0; i--) {
      const k = j * nx + i;
      prueba(k, i + 1, j, 3);
      prueba(k, i, j + 1, 3);
      prueba(k, i + 1, j + 1, 4);
      prueba(k, i - 1, j + 1, 4);
    }
  for (let k = 0; k < d.length; k++) d[k] /= 3;
  return d;
}

export function mediana(valores) {
  if (!valores.length) return NaN;
  const v = Float64Array.from(valores).sort();
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}
