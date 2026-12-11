// Lámina pintada de cada escena: la textura que se hornea sobre el relieve del visor 3D.
// Nieve con sombras azuladas y oclusión, roca en las pendientes fuertes, bosque (copas sombreadas de coníferas y
// velo de ramas de las hayas sin hoja), claros bajo pistas y remontes, pistas pisadas, prado invernal por debajo de
// la cota base, agua, carreteras, aparcamientos y edificios. Deja en la caché la lámina (WebP de 4 píxeles por celda y de la mitad) y
// la lista de árboles para el visor.
// Uso: node tools/3d/lamina.mjs [estación o escena…]
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { proyeccion } from '../lib/geo.mjs';
import { DIFICULTADES, esDificultad } from '../../src/lib/dificultad.ts';
import {
  argumentos,
  CACHE,
  escenas,
  estaciones,
  leerJSON,
  leerRejilla,
  pistasDe,
  ruta,
  rutaArboles,
  rutaDetalle,
  rutaLamina,
} from './comun.mjs';
import { gauss } from './rejilla.mjs';
import { azar, fbm, generador, ruido, semillaDe } from './ruido.mjs';

/** Colores (RGB 0-255) en luz y en sombra. */
const C = {
  nieveLuz: [251, 252, 253],
  nieveSombra: [128, 150, 190],
  rocaLuz: [166, 160, 156],
  rocaSombra: [76, 74, 92],
  pradoLuz: [198, 190, 146],
  pradoSombra: [112, 114, 92],
  coniferaLuz: [104, 138, 96],
  coniferaSombra: [26, 52, 52],
  // Hayedo en invierno: ramas desnudas, gris pardo, y la nieve se ve entre ellas
  hayaLuz: [138, 118, 108],
  hayaSombra: [80, 68, 76],
  hielo: [212, 226, 236],
  agua: [92, 136, 168],
  carretera: [86, 88, 96],
  camino: [150, 146, 142],
  aparcamiento: [196, 200, 207],
  edificio: [104, 94, 90],
};
/**
 * Sol: 35° de altura y 110° a la izquierda de la vista principal (que mira ladera arriba), es decir, de lado y algo
 * por detrás de quien mira, para que las laderas de cara tengan relieve. Sin orientación, del noroeste.
 */
const SOL_ALTURA = 35;
const SOL_DESVIO = 110;
const SOL_POR_DEFECTO = 315;
/** Anchos (m) de los claros del bosque y de la nieve pisada. */
const CLARO = { pista: 34, nordica: 10, trineo: 8, remonte: 16, arrastre: 10 };
const PISADO = { pista: 22, nordica: 5, trineo: 4 };
/** Árboles 3D como máximo por escena (el visor de gama baja usa los primeros). */
const MAX_ARBOLES = 15000;
/** Cordilleras donde, sin etiqueta leaf_type, el bosque se supone de frondosas (hayedos). */
const FRONDOSAS = new Set(['Cordillera Cantábrica']);

const mezcla = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const tono = (sombra, luz, t) => mezcla(sombra, luz, Math.min(Math.max(t, 0), 1));
const suave = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

async function rasterizar(cuerpo, W, H) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${cuerpo}</svg>`;
  const { data } = await sharp(Buffer.from(svg), { limitInputPixels: false })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const m = new Float32Array(W * H);
  for (let k = 0; k < m.length; k++) m[k] = data[k * 4 + 3] / 255;
  return { m, rgb: data };
}

async function lamina(esc) {
  const t0 = Date.now();
  const est = estaciones().find((e) => e.id === esc.estacion);
  const g = leerRejilla(rutaDetalle(esc.id));
  const W = g.nx,
    H = g.ny,
    texel = g.celda;
  const yArriba = g.y0 + (H - 1) * texel;
  const pr = proyeccion(esc.origen);
  const aPx = (latlng) => {
    const [x, y] = pr.aXY(latlng);
    return [(x - g.x0) / texel + 0.5, (yArriba - y) / texel + 0.5];
  };
  const camino = (lineas, cerrar = false) =>
    lineas
      .map(
        (l) =>
          'M' +
          l
            .map(aPx)
            .map(([a, b]) => `${a.toFixed(1)} ${b.toFixed(1)}`)
            .join('L') +
          (cerrar ? 'Z' : ''),
      )
      .join('');
  const relleno = (poligonos, color = '#fff') =>
    poligonos.length
      ? `<path fill="${color}" fill-rule="evenodd" d="${poligonos.map((p) => camino([...p.exterior, ...(p.huecos ?? [])], true)).join('')}"/>`
      : '';
  const trazo = (lineas, metros, color = '#fff') =>
    lineas.length
      ? `<path fill="none" stroke="${color}" stroke-width="${(metros / texel).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" d="${camino(lineas)}"/>`
      : '';

  // ——— Datos ———
  const archivoEntorno = ruta('research', 'osm', 'entorno', `${esc.id}.json`);
  if (!fs.existsSync(archivoEntorno))
    throw new Error(`Falta el entorno de ${esc.id}: node tools/3d/entorno.mjs ${esc.id}`);
  const ent = leerJSON(archivoEntorno);
  const datos = pistasDe(esc.estacion);
  const ids = new Set([...esc.pistas, ...esc.remontes]);
  const pistas = datos.pistas.filter((p) => ids.has(p.id));
  const remontes = datos.remontes.filter((r) => ids.has(r.id));
  const archivoAnalitica = ruta('data', 'analitica', `${esc.estacion}.json`);
  const analitica = fs.existsSync(archivoAnalitica) ? leerJSON(archivoAnalitica) : null;

  // ——— Máscaras ———
  const porHoja = { coniferas: [], frondosas: [], mixto: [] };
  const hojaPorDefecto = FRONDOSAS.has(est.cordillera) ? 'frondosas' : 'coniferas';
  for (const b of ent.bosque)
    porHoja[
      b.hoja === 'needleleaved'
        ? 'coniferas'
        : b.hoja === 'broadleaved'
          ? 'frondosas'
          : b.hoja === 'mixed'
            ? 'mixto'
            : hojaPorDefecto
    ].push(b);
  const lineasDe = (lista, filtro) => lista.filter(filtro).map((p) => p.c);
  const esLinea = (p) => !p.a;
  const tipoPista = (p) => (p.d === 'nordica' ? 'nordica' : p.d === 'trineo' ? 'trineo' : 'pista');
  const arrastre = (r) => ['drag_lift', 't-bar', 'j-bar', 'platter', 'rope_tow', 'magic_carpet'].includes(r.t);
  const areas = pistas.filter((p) => p.a).map((p) => ({ exterior: [p.c] }));
  const claros =
    relleno(areas) +
    ['pista', 'nordica', 'trineo']
      .map((k) =>
        trazo(
          lineasDe(pistas, (p) => esLinea(p) && tipoPista(p) === k),
          CLARO[k],
        ),
      )
      .join('') +
    trazo(
      lineasDe(remontes, (r) => !arrastre(r)),
      CLARO.remonte,
    ) +
    trazo(lineasDe(remontes, arrastre), CLARO.arrastre);
  const pisado =
    relleno(areas) +
    ['pista', 'nordica', 'trineo']
      .map((k) =>
        trazo(
          lineasDe(pistas, (p) => esLinea(p) && tipoPista(p) === k),
          PISADO[k],
        ),
      )
      .join('');
  // Las áreas (zonas de debutantes, snowparks) llevan un tinte del color de su dificultad
  const tinte = pistas
    .filter((p) => p.a)
    .map((p) => relleno([{ exterior: [p.c] }], DIFICULTADES[esDificultad(p.d) ? p.d : 'sin-dato'].color))
    .join('');
  const principales = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'];
  const [
    mCon,
    mFro,
    mMix,
    mClaro,
    mPisado,
    mTinte,
    mRoca,
    mCanchal,
    mCortado,
    mAgua,
    mRio,
    mArroyo,
    mCarr,
    mLocal,
    mAparc,
    mEdif,
  ] = await Promise.all([
    rasterizar(relleno(porHoja.coniferas), W, H),
    rasterizar(relleno(porHoja.frondosas), W, H),
    rasterizar(relleno(porHoja.mixto), W, H),
    rasterizar(claros, W, H),
    rasterizar(pisado, W, H),
    rasterizar(tinte, W, H),
    rasterizar(relleno(ent.roca), W, H),
    rasterizar(relleno([...ent.canchal, ...ent.glaciar]), W, H),
    rasterizar(trazo(ent.cortados, 9), W, H),
    rasterizar(relleno(ent.agua), W, H),
    rasterizar(
      trazo(
        ent.rios.filter((r) => r.tipo === 'river').map((r) => r.c),
        9,
      ),
      W,
      H,
    ),
    rasterizar(
      trazo(
        ent.rios.filter((r) => r.tipo !== 'river').map((r) => r.c),
        3.5,
      ),
      W,
      H,
    ),
    rasterizar(
      trazo(
        ent.carreteras.filter((c) => principales.includes(c.tipo)).map((c) => c.c),
        8,
      ),
      W,
      H,
    ),
    rasterizar(
      trazo(
        ent.carreteras.filter((c) => ['unclassified', 'residential', 'service'].includes(c.tipo)).map((c) => c.c),
        4.5,
      ),
      W,
      H,
    ),
    rasterizar(relleno(ent.aparcamientos), W, H),
    rasterizar(relleno(ent.edificios), W, H),
  ]);

  // ——— Luz ———
  const vista = analitica?.orientacion ? (analitica.orientacion.grados + 180) % 360 : null;
  const solAz = (vista == null ? SOL_POR_DEFECTO : (vista - SOL_DESVIO + 360) % 360) * (Math.PI / 180);
  const solAlt = SOL_ALTURA * (Math.PI / 180);
  const L = [Math.sin(solAz) * Math.cos(solAlt), Math.cos(solAz) * Math.cos(solAlt), Math.sin(solAlt)];
  // Oclusión ambiental aproximada: cuánto más bajo está cada punto que su entorno a 30 y a 120 m
  const a30 = gauss(g.datos, W, H, 30 / texel);
  const a120 = gauss(g.datos, W, H, 120 / texel);
  const cotas = [est.altitud?.min, analitica?.cotas.min].filter((v) => v != null);
  const cotaPrado = cotas.length ? Math.min(...cotas) - 40 : -Infinity;
  const semilla = semillaDe(esc.id);

  const rocaOsm = gauss(mRoca.m, W, H, 8 / texel);
  const canchalOsm = gauss(mCanchal.m, W, H, 8 / texel);

  // Densidad del bosque, suavizada para que el borde no siga las aristas del polígono de OSM
  const bosqueBruto = new Float32Array(W * H);
  for (let k = 0; k < bosqueBruto.length; k++)
    bosqueBruto[k] = Math.max(mCon.m[k], mFro.m[k], mMix.m[k]) * (1 - mClaro.m[k]);
  const densidad = gauss(bosqueBruto, W, H, 8 / texel);
  // La especie se decide con las máscaras suavizadas igual que la densidad: fuera del polígono, donde el borde
  // difuminado deja árboles sueltos, manda el bosque más cercano (con las máscaras tal cual, todo hayedo salía
  // ribeteado de pinos).
  const [sCon, sFro, sMix] = [mCon, mFro, mMix].map((m) => gauss(m.m, W, H, 8 / texel));
  /**
   * Proporción de hayas (0 pinar, 1 hayedo) en el punto (x, y), que cae en el píxel p. En el bosque mixto, la
   * proporción va y viene en rodales de unos 120 m. Cada árbol elige especie al azar con esta proporción, así que
   * donde cambia el bosque las dos especies se mezclan árbol a árbol y no hay frontera dibujada.
   */
  const pesoHaya = (p, x, y) => {
    const total = sCon[p] + sFro[p] + sMix[p];
    if (!(total > 1e-6)) return 0;
    const rodal = sMix[p] > 1e-4 ? suave(0.2, 0.8, fbm(x, y, 120, 2, semilla + 90)) : 0;
    return (sFro[p] + sMix[p] * rodal) / total;
  };
  // Dónde puede haber coníferas a menos de una celda y media (las máscaras suavizadas llegan a unos 24 m del
  // polígono; esta, a unos 48): fuera, no hace falta buscarlas
  const cercaCon = gauss(
    Float32Array.from(mCon.m, (v, k) => Math.max(v, mMix.m[k])),
    W,
    H,
    16 / texel,
  );
  const indiceEn = (x, y) => {
    const i = Math.round((x - g.x0) / texel),
      fila = H - 1 - Math.round((y - g.y0) / texel);
    return i < 0 || fila < 0 || i >= W || fila >= H ? -1 : fila * W + i;
  };
  /** Ruido de unos 35 m que mueve el borde del bosque: avanza y retrocede, y quedan árboles sueltos fuera. */
  const bordeEn = (x, y, sem) => (fbm(x, y, 35, 2, sem + 11) - 0.5) * 0.9;
  // Coníferas: copas de unos 7 m (al menos tres píxeles, para que se lean como árboles) que dejan ver la nieve
  const CELDA_CONIFERA = Math.max(7, texel * 3.2);
  const SEM_CONIFERA = semilla + 200;

  // Copas de las coníferas (ruido celular). Cada árbol existe o no según la densidad del bosque en su centro, así
  // el borde se deshace árbol a árbol, y es conífera o haya según `pesoHaya` en ese mismo centro: en el bosque
  // mixto quedan coníferas sueltas sobre el velo de las hayas. Devuelve [cobertura 0-1, iluminación 0-1, azar
  // propio del árbol 0-1]
  const copa = (x, y, p) => {
    if (!(cercaCon[p] > 1e-5)) return [0, 0, 0];
    const celda = CELDA_CONIFERA,
      sem = SEM_CONIFERA;
    const cx = Math.floor(x / celda),
      cy = Math.floor(y / celda);
    let mejor = 2,
      cubre = 0,
      luz = 0,
      propio = 0;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const i = cx + dx,
          j = cy + dy;
        const px = (i + 0.15 + 0.7 * azar(i, j, sem)) * celda,
          py = (j + 0.15 + 0.7 * azar(i, j, sem + 1)) * celda;
        const q = indiceEn(px, py);
        if (q < 0 || densidad[q] < 0.01) continue;
        if (densidad[q] + bordeEn(px, py, sem) < 0.3 + 0.35 * azar(i, j, sem + 7)) continue;
        if (azar(i, j, sem + 5) < pesoHaya(q, px, py)) continue;
        const r = celda * (0.56 + 0.16 * azar(i, j, sem + 2));
        // Copa algo lobulada, para que el bosque no parezca hecho de círculos
        const d = (Math.hypot(x - px, y - py) / r) * (0.85 + 0.3 * ruido(x, y, celda * 0.4, sem + 9));
        if (d < 1 && d < mejor) {
          mejor = d;
          const nx = (x - px) / r,
            ny = (y - py) / r,
            nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
          cubre = Math.min(1, (1 - d) * 4);
          luz = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
          propio = azar(i, j, sem + 3);
        }
      }
    return [cubre, luz, propio];
  };
  /**
   * Hayas sin hoja: un velo pardo de ramas sobre la nieve, con las copas como manchas difusas algo más tupidas y
   * ramas finas por encima. El velo no baja de un mínimo dentro del bosque: con las copas sueltas sobre la nieve
   * salía un mosaico de guijarros. Copas cada 9 m (al menos tres píxeles); el borde se deshace con el mismo ruido
   * que el de las coníferas y con las propias copas.
   */
  const CELDA_HAYA = Math.max(9, texel * 3.2);
  const SEM_HAYA = semilla + 300;
  const veloHaya = (x, y, p, wHaya) => {
    if (!(wHaya > 0.001)) return 0;
    const celda = CELDA_HAYA,
      sem = SEM_HAYA;
    const cx = Math.floor(x / celda),
      cy = Math.floor(y / celda);
    let copas = 0;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const i = cx + dx,
          j = cy + dy;
        const px = (i + 0.15 + 0.7 * azar(i, j, sem)) * celda,
          py = (j + 0.15 + 0.7 * azar(i, j, sem + 1)) * celda;
        const r = celda * (0.6 + 0.25 * azar(i, j, sem + 2));
        const d = (Math.hypot(x - px, y - py) / r) * (0.85 + 0.3 * ruido(x, y, celda * 0.4, sem + 9));
        if (d < 1) copas = Math.max(copas, (1 - d * d) * (0.6 + 0.4 * azar(i, j, sem + 3)));
      }
    const presencia = suave(0.2, 0.7, densidad[p] + bordeEn(x, y, sem) + 0.35 * (copas - 0.5));
    if (!(presencia > 0)) return 0;
    const ramas = ruido(x, y, Math.max(1.6, texel * 1.2), sem + 4);
    return wHaya * presencia * (0.18 + 0.42 * copas + 0.15 * ramas);
  };
  const desfaseSombra = CELDA_CONIFERA * 0.45;

  // ——— Pintura ———
  const img = Buffer.alloc(W * H * 3);
  const sub = texel > 2 ? 2 : 1;
  for (let fila = 0; fila < H; fila++) {
    const j = H - 1 - fila; // la rejilla va de sur a norte; la imagen, de norte a sur
    for (let i = 0; i < W; i++) {
      const k = j * W + i,
        p = fila * W + i;
      const x = g.x0 + i * texel,
        y = g.y0 + j * texel;
      const h = g.datos[k];
      const gx = (g.datos[j * W + Math.min(i + 1, W - 1)] - g.datos[j * W + Math.max(i - 1, 0)]) / (2 * texel);
      const gy = (g.datos[Math.min(j + 1, H - 1) * W + i] - g.datos[Math.max(j - 1, 0) * W + i]) / (2 * texel);
      const nn = Math.hypot(gx, gy, 1);
      const lambert = Math.max(0, (-gx * L[0] - gy * L[1] + L[2]) / nn);
      const pendiente = Math.hypot(gx, gy);
      const ao = Math.min(Math.max(1 + 0.006 * (h - a30[k]) + 0.0018 * (h - a120[k]), 0.7), 1.06);
      const grano = fbm(x, y, 60, 3, semilla) - 0.5;

      // Nieve, con la pisada de las pistas más lisa y algo más clara
      const luzNieve = (0.16 + 0.95 * lambert) * ao;
      const pis = mPisado.m[p];
      let col = tono(C.nieveSombra, C.nieveLuz, luzNieve + grano * 0.05 * (1 - pis) + pis * 0.04);

      // Prado invernal por debajo de la cota base, con el borde irregular
      const wPrado = suave(cotaPrado + 25, cotaPrado - 45, h + grano * 90);
      if (wPrado > 0)
        col = mezcla(col, tono(C.pradoSombra, C.pradoLuz, (0.25 + 0.85 * lambert) * ao + grano * 0.15), wPrado);

      // Roca: pendientes de más de unos 38°, roca y canchales de OSM y cortados
      const fino = fbm(x, y, 14, 2, semilla + 50) - 0.5;
      let wRoca = suave(0.66, 0.9, pendiente + fino * 0.22);
      // La roca y los canchales de OSM, difuminados y salpicados: en invierno la nieve tapa casi todo lo llano
      const manchas = suave(0.35, 0.65, fbm(x, y, 25, 2, semilla + 70));
      wRoca = Math.max(wRoca, rocaOsm[p] * (0.08 + 0.6 * suave(0.35, 0.8, pendiente)) * manchas);
      wRoca = Math.max(wRoca, canchalOsm[p] * 0.25 * suave(0.3, 0.7, pendiente) * manchas, mCortado.m[p] * 0.85);
      if (wRoca > 0)
        col = mezcla(col, tono(C.rocaSombra, C.rocaLuz, (0.12 + 1.0 * lambert) * ao + fino * 0.25), Math.min(wRoca, 1));

      // Agua: helada por encima del prado, líquida por debajo; ríos y arroyos solo donde no hay nieve
      if (mAgua.m[p] > 0) col = mezcla(col, wPrado > 0.5 ? C.agua : C.hielo, mAgua.m[p]);
      const rio = Math.max(mRio.m[p], mArroyo.m[p] * 0.8) * wPrado;
      if (rio > 0) col = mezcla(col, C.agua, rio);

      // Bosque (fuera de los claros de pistas y remontes): nieve en sombra bajo los árboles y copas iluminadas por el
      // sol y por la ladera, para que el relieve se siga leyendo dentro del bosque
      const dens = densidad[p];
      if (dens > 0.005) {
        const wHaya = pesoHaya(p, x, y);
        // La nieve bajo el bosque, en sombra azulada: más bajo el pinar cerrado que bajo el hayedo sin hoja. Sigue
        // llevando el sombreado de la ladera, que es lo que deja leer el relieve dentro del bosque
        const sotobosque = mezcla(
          col,
          [col[0] * 0.6, col[1] * 0.66, col[2] * 0.8],
          suave(0.2, 0.9, dens) * (0.6 - 0.45 * wHaya),
        );
        const luzLadera = (0.12 + 1.1 * lambert) * ao;
        let r = 0,
          gg = 0,
          b = 0;
        for (let sy = 0; sy < sub; sy++)
          for (let sx = 0; sx < sub; sx++) {
            const xs = x + ((sx + 0.5) / sub - 0.5) * texel,
              ys = y + ((sy + 0.5) / sub - 0.5) * texel;
            const [cubre, luz, propio] = copa(xs, ys, p);
            // Sombra arrojada de las copas sobre la nieve, hacia el lado contrario al sol
            const [sombra] = copa(xs + L[0] * desfaseSombra, ys + L[1] * desfaseSombra, p);
            let c = mezcla(sotobosque, [sotobosque[0] * 0.78, sotobosque[1] * 0.8, sotobosque[2] * 0.88], sombra);
            // Hayas: el velo de ramas, teñido por la luz de la ladera
            const velo = veloHaya(xs, ys, p, wHaya);
            if (velo > 0)
              c = mezcla(c, tono(C.hayaSombra, C.hayaLuz, 0.1 + 0.85 * luzLadera), velo * (1 - mClaro.m[p]));
            // Coníferas encima, con nieve en las ramas de la cara al sol, más en unos árboles que en otros
            if (cubre > 0) {
              const copaCol = mezcla(
                tono(C.coniferaSombra, C.coniferaLuz, (0.2 + 0.8 * luz) * luzLadera),
                C.nieveLuz,
                (0.08 + 0.22 * propio) * suave(0.55, 0.95, luz) * Math.min(luzLadera, 1),
              );
              // Las copas no invaden el claro de pistas y remontes
              c = mezcla(c, copaCol, cubre * (1 - mClaro.m[p]));
            }
            r += c[0];
            gg += c[1];
            b += c[2];
          }
        const n = sub * sub;
        col = [r / n, gg / n, b / n];
      }

      // Tinte de las áreas, aparcamientos, carreteras y edificios
      if (mTinte.m[p] > 0) {
        const q = p * 4;
        col = mezcla(col, [mTinte.rgb[q], mTinte.rgb[q + 1], mTinte.rgb[q + 2]], mTinte.m[p] * 0.14);
      }
      if (mAparc.m[p] > 0) col = mezcla(col, C.aparcamiento, mAparc.m[p] * 0.85);
      if (mLocal.m[p] > 0) col = mezcla(col, C.camino, mLocal.m[p] * 0.85);
      if (mCarr.m[p] > 0) col = mezcla(col, C.carretera, mCarr.m[p]);
      if (mEdif.m[p] > 0) col = mezcla(col, C.edificio, mEdif.m[p]);

      img[p * 3] = Math.min(255, Math.max(0, Math.round(col[0])));
      img[p * 3 + 1] = Math.min(255, Math.max(0, Math.round(col[1])));
      img[p * 3 + 2] = Math.min(255, Math.max(0, Math.round(col[2])));
    }
  }

  fs.mkdirSync(path.join(CACHE, 'laminas'), { recursive: true });
  const base = sharp(img, { raw: { width: W, height: H, channels: 3 } });
  await base.clone().webp({ quality: 65, effort: 6 }).toFile(rutaLamina(esc.id, 'grande'));
  await base
    .clone()
    .resize(Math.round(W / 2), Math.round(H / 2), { kernel: 'lanczos3' })
    .webp({ quality: 80, effort: 6 })
    .toFile(rutaLamina(esc.id, 'pequena'));

  // ——— Árboles 3D: rejilla con desplazamiento al azar dentro del bosque, en orden aleatorio ———
  const bosqueFinal = new Float32Array(W * H);
  let celdasBosque = 0;
  for (let k = 0; k < bosqueFinal.length; k++) {
    bosqueFinal[k] =
      Math.max(mCon.m[k], mFro.m[k], mMix.m[k]) *
      (1 - mClaro.m[k]) *
      (1 - mEdif.m[k]) *
      (1 - mCarr.m[k]) *
      (1 - mAgua.m[k]);
    if (bosqueFinal[k] > 0.5) celdasBosque++;
  }
  const area = celdasBosque * texel * texel;
  const paso = Math.max(6, Math.sqrt(area / MAX_ARBOLES));
  const aleatorio = generador(semilla);
  const arboles = [];
  const ancho = (W - 1) * texel,
    alto = (H - 1) * texel;
  for (let y = paso / 2; y < alto; y += paso)
    for (let x = paso / 2; x < ancho; x += paso) {
      const ax = x + (aleatorio() - 0.5) * paso * 0.9,
        ay = y + (aleatorio() - 0.5) * paso * 0.9;
      const i = Math.round(ax / texel),
        fila = H - 1 - Math.round(ay / texel);
      // Fuera de la lámina (el desplazamiento puede sacarlo por el borde este o el norte, y por el este el índice
      // saltaba a la fila siguiente y dejaba árboles fuera del recuadro)
      if (i < 0 || i >= W || fila < 0 || fila >= H) continue;
      const p = fila * W + i;
      if (!(bosqueFinal[p] > 0.5) || aleatorio() > 0.9) continue;
      // La misma proporción de especies que la lámina en ese punto, también en el bosque mixto
      const haya = aleatorio() < pesoHaya(p, g.x0 + ax, g.y0 + ay);
      // Las hayas en 3D son copas macizas: con menos, el velo de ramas de la lámina y la nieve se siguen viendo
      if (haya && aleatorio() < 0.45) continue;
      arboles.push([
        +(g.x0 + ax).toFixed(1),
        +(g.y0 + ay).toFixed(1),
        haya ? 1 : 0,
        +(0.75 + 0.5 * aleatorio()).toFixed(2),
      ]);
    }
  for (let k = arboles.length - 1; k > 0; k--) {
    const r = Math.floor(aleatorio() * (k + 1));
    [arboles[k], arboles[r]] = [arboles[r], arboles[k]];
  }
  fs.writeFileSync(
    rutaArboles(esc.id),
    JSON.stringify({ paso: +paso.toFixed(1), arboles: arboles.slice(0, MAX_ARBOLES) }),
  );

  const kb = (f) => Math.round(fs.statSync(f).size / 1024);
  return {
    escena: esc.id,
    lamina: `${W} × ${H}`,
    'texel (m)': +texel.toFixed(2),
    'KB grande': kb(rutaLamina(esc.id, 'grande')),
    'KB pequeña': kb(rutaLamina(esc.id, 'pequena')),
    arboles: Math.min(arboles.length, MAX_ARBOLES),
    'sol (°)': Math.round((solAz * 180) / Math.PI),
    segundos: ((Date.now() - t0) / 1000).toFixed(1),
  };
}

const resumen = [];
for (const esc of escenas(argumentos())) {
  console.log(`Lámina de ${esc.id}…`);
  resumen.push(await lamina(esc));
}
console.table(resumen);
