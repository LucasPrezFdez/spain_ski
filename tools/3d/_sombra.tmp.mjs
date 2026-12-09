import sharp from 'sharp';
import { leerRejilla, rutaDetalle } from './comun.mjs';
const r = leerRejilla(rutaDetalle(process.argv[2]));
const { nx, ny, celda, datos } = r;
const img = Buffer.alloc(nx * ny);
const az = (315 * Math.PI) / 180,
  el = (40 * Math.PI) / 180;
const lx = Math.sin(az) * Math.cos(el),
  ly = Math.cos(az) * Math.cos(el),
  lz = Math.sin(el);
for (let j = 1; j < ny - 1; j++)
  for (let i = 1; i < nx - 1; i++) {
    const k = j * nx + i;
    const gx = (datos[k + 1] - datos[k - 1]) / (2 * celda),
      gy = (datos[k + nx] - datos[k - nx]) / (2 * celda);
    const n = Math.hypot(gx, gy, 1);
    const s = (-gx * lx - gy * ly + lz) / n;
    img[(ny - 1 - j) * nx + i] = Math.max(0, Math.min(255, s * 255));
  }
await sharp(img, { raw: { width: nx, height: ny, channels: 1 } })
  .png()
  .toFile(process.argv[3]);
console.log(nx, ny, celda);
