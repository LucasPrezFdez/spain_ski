// Textos de la ficha que aparece al pulsar una pista o un remonte en el visor.
import { DIFICULTADES, esDificultad, nombreRemonte } from '../lib/dificultad.ts';
import { fmtKm, fmtN } from '../lib/formato.ts';
import type { GrupoPista, PistaVector, RemonteVector } from './tipos.ts';

export interface TextoFicha {
  titulo: string;
  tipo: string;
  datos: string[];
}

const km = (m: number) => fmtKm(Math.round(m / 100) / 10);

export function fichaPista(p: PistaVector, g: GrupoPista | undefined, largoDibujado: number): TextoFicha {
  const dif = esDificultad(p.d) ? p.d : 'sin-dato';
  const info = DIFICULTADES[dif];
  const circuito = dif === 'nordica' || dif === 'trineo';
  const tipo = p.a
    ? `${info.nombre} (zona)`
    : dif === 'verde' || dif === 'azul' || dif === 'roja' || dif === 'negra'
      ? `Pista ${info.nombre.toLowerCase()}`
      : info.nombre;
  const datos: string[] = [];
  const largo = g?.longitud ?? largoDibujado;
  if (!p.a && largo > 0) datos.push(km(largo));
  if (circuito) {
    if (g?.min != null && g.max != null) datos.push(`entre ${fmtN(g.min)} y ${fmtN(g.max)} m`);
    if (g?.subida) datos.push(`${fmtN(g.subida)} m de subida`);
  } else {
    if (g?.desnivel) datos.push(`${fmtN(g.desnivel)} m de desnivel`);
    if (g?.media) datos.push(`${fmtN(g.media)} % de media`);
    if (g?.maxima && g.maxima !== g.media) datos.push(`${fmtN(g.maxima)} % máx.`);
  }
  return { titulo: p.n || 'Sin nombre en el mapa', tipo, datos };
}

export function fichaRemonte(r: RemonteVector): TextoFicha {
  const tipo = nombreRemonte(r.t);
  const datos: string[] = [];
  if (r.longitud) datos.push(km(r.longitud));
  if (r.desnivel) datos.push(`${fmtN(r.desnivel)} m de desnivel`);
  if (r.cap) datos.push(`${fmtN(r.cap)} personas por hora`);
  if (r.pl && r.pl > 1) datos.push(`${r.pl} plazas`);
  return { titulo: r.n || tipo, tipo, datos };
}
