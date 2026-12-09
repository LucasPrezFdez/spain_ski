// Utilidades para los datos de OpenStreetMap: consultas a Overpass con reintentos y anillos de polígonos
import fs from 'node:fs';
import path from 'node:path';

const SERVIDORES = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Lanza la consulta en los servidores de Overpass, por turnos, con espera creciente entre vueltas.
 * Si `destino` existe y no se pide `forzar`, devuelve la copia guardada sin ir a la red.
 * `vacioValido`: una respuesta sin elementos cuenta como buena (en el entorno de una escena puede no haber nada).
 */
export async function overpass(consulta, destino, { forzar = false, vacioValido = false, vueltas = 5 } = {}) {
  if (destino && !forzar && fs.existsSync(destino)) return JSON.parse(fs.readFileSync(destino, 'utf8'));
  let pausa = 5000;
  for (let vuelta = 0; vuelta < vueltas; vuelta++) {
    for (const url of SERVIDORES) {
      try {
        const r = await fetch(url, {
          method: 'POST',
          body: 'data=' + encodeURIComponent(consulta),
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'estaciones-esqui/0.1' },
        });
        const texto = await r.text();
        let j = null;
        try {
          j = JSON.parse(texto);
        } catch {
          /* respuesta no JSON: el servidor está saturado, se prueba el siguiente */
        }
        const ok = r.ok && j && Array.isArray(j.elements) && (vacioValido || j.elements.length > 0) && !j.remark;
        console.log(
          `  overpass ${new URL(url).host} ${r.status} ${(texto.length / 1024).toFixed(0)} KB ${ok ? 'bien' : 'mal'}`,
        );
        if (ok) {
          if (destino) {
            fs.mkdirSync(path.dirname(destino), { recursive: true });
            fs.writeFileSync(destino, JSON.stringify(j));
          }
          return j;
        }
      } catch (e) {
        console.log(`  overpass ${new URL(url).host} error: ${e.message}`);
      }
    }
    await espera(pausa);
    pausa *= 2;
  }
  throw new Error('Overpass no respondió tras varios intentos');
}

/** Une los tramos de una relación multipolígono en anillos cerrados. */
export function coser(partes) {
  const iguales = (a, b) => a[0] === b[0] && a[1] === b[1];
  const libres = partes.map((p) => p.slice());
  const anillos = [];
  while (libres.length) {
    let anillo = libres.shift();
    let crecio = true;
    while (!iguales(anillo[0], anillo.at(-1)) && crecio) {
      crecio = false;
      for (let i = 0; i < libres.length; i++) {
        const p = libres[i];
        if (iguales(anillo.at(-1), p[0])) anillo = anillo.concat(p.slice(1));
        else if (iguales(anillo.at(-1), p.at(-1))) anillo = anillo.concat(p.slice(0, -1).reverse());
        else if (iguales(anillo[0], p.at(-1))) anillo = p.concat(anillo.slice(1));
        else if (iguales(anillo[0], p[0])) anillo = p.slice().reverse().concat(anillo.slice(1));
        else continue;
        libres.splice(i, 1);
        crecio = true;
        break;
      }
    }
    anillos.push(anillo);
  }
  return anillos;
}

const puntos = (geom) => geom.map((g) => [g.lat, g.lon]);

/** Anillos [lat, lng] de una vía cerrada o de una relación multipolígono; `rol` elige los exteriores o los huecos. */
export function anillos(el, rol = 'outer') {
  if (el.type === 'way') return rol === 'outer' && el.geometry ? [puntos(el.geometry)] : [];
  return coser(
    (el.members || [])
      .filter((m) => (rol === 'inner' ? m.role === 'inner' : m.role !== 'inner') && m.geometry)
      .map((m) => puntos(m.geometry)),
  );
}

/** Pistas y remontes abandonados, en desuso, derribados o solo proyectados. */
export const fueraDeServicio = (t) =>
  ['abandoned', 'disused', 'razed', 'proposed', 'construction'].some((k) => t[k] === 'yes') ||
  /abandonad/i.test(t.description || '');
