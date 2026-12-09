// Formato de los recursos 3D de public/3d (tools/3d/salida.mjs) y su lectura en el navegador

export interface EscenaManifiesto {
  id: string;
  nombre: string | null;
  /** [lat, lng] del centro: origen de las coordenadas métricas locales (x al este, y al norte) */
  origen: [number, number];
  x0: number;
  y0: number;
  /** Separación de los nodos de la malla, en metros */
  celda: number;
  nx: number;
  ny: number;
  cotas: { min: number; max: number };
  lamina: { ancho: number; alto: number };
  /** Rumbo (grados desde el norte) hacia el que mira la cámara al empezar: ladera arriba */
  vista: number | null;
  arboles: number;
  archivos: { relieve: string; laminaPequena: string; laminaGrande: string; vectores: string; arboles: string };
  bytes: Record<string, number>;
}
export interface Manifiesto {
  version: 1;
  estacion: string;
  atribucion: string;
  escenas: EscenaManifiesto[];
}

async function inflar(comprimido: ArrayBuffer | Uint8Array): Promise<Uint8Array> {
  const flujo = new Blob([comprimido as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(flujo).arrayBuffer());
}

/**
 * Alturas de la malla en metros (filas de sur a norte). El archivo guarda decímetros en Uint16, como residuos de un
 * predictor de gradiente (izquierda + abajo − diagonal), con los bytes bajos y altos en dos planos y comprimido con zlib.
 */
export async function decodificarRelieve(
  comprimido: ArrayBuffer | Uint8Array,
  nx: number,
  ny: number,
): Promise<Float32Array> {
  const planos = await inflar(comprimido);
  const n = nx * ny;
  if (planos.length !== n * 2) throw new Error(`Relieve de ${planos.length} bytes; se esperaban ${n * 2}`);
  const dm = new Uint16Array(n);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      const a = i ? dm[k - 1]! : 0,
        b = j ? dm[k - nx]! : 0,
        c = i && j ? dm[k - nx - 1]! : 0;
      const pred = i && j ? a + b - c : i ? a : b;
      dm[k] = (planos[k]! | (planos[k + n]! << 8)) + pred;
    }
  const m = new Float32Array(n);
  for (let k = 0; k < n; k++) m[k] = dm[k]! / 10;
  return m;
}

export interface Arbol {
  x: number;
  y: number;
  /** 0 conífera, 1 frondosa */
  especie: number;
  /** Escala de 0,5 a 1,5 */
  escala: number;
}

/** Árboles: 6 bytes cada uno (x e y en 1/65535 de la escena, especie y escala), comprimidos con zlib. */
export async function decodificarArboles(comprimido: ArrayBuffer | Uint8Array, e: EscenaManifiesto): Promise<Arbol[]> {
  const b = await inflar(comprimido);
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const ancho = (e.nx - 1) * e.celda,
    alto = (e.ny - 1) * e.celda;
  const sal: Arbol[] = [];
  for (let o = 0; o + 6 <= b.length; o += 6)
    sal.push({
      x: e.x0 + (v.getUint16(o, true) / 65535) * ancho,
      y: e.y0 + (v.getUint16(o + 2, true) / 65535) * alto,
      especie: b[o + 4]!,
      escala: 0.5 + b[o + 5]! / 255,
    });
  return sal;
}
