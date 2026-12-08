// Parte pesada de <mapa-pistas>: carga Leaflet y dibuja pistas y remontes
import { CAPAS } from '../lib/capas.ts';
import { COLOR_REMONTE, DIFICULTADES, esDificultad, nombreRemonte } from '../lib/dificultad.ts';
import { fmtKm, fmtN } from '../lib/formato.ts';
import type { DatosPistas } from '../lib/pistas.ts';
import { L, capaGuardada, capaTeselas, crearMapa, esc, guardarCapa } from './leaflet-comun.ts';

export async function pintarPistas(raiz: HTMLElement): Promise<void> {
  const caja = raiz.querySelector<HTMLElement>('[data-mapa]');
  if (!caja) return;
  const respuesta = await fetch(`/pistas/${raiz.dataset.id}.json`);
  if (!respuesta.ok) throw new Error(String(respuesta.status));
  const datos = (await respuesta.json()) as DatosPistas;
  caja.replaceChildren();

  const mapa = crearMapa(caja);
  const fondos = { [CAPAS.topo.nombre]: capaTeselas(CAPAS.topo), [CAPAS.ortofoto.nombre]: capaTeselas(CAPAS.ortofoto) };
  fondos[capaGuardada(Object.keys(fondos), CAPAS.topo.nombre)]!.addTo(mapa);
  L.control.layers(fondos, undefined, { position: 'topright' }).addTo(mapa);
  L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(mapa);
  mapa.on('baselayerchange', (ev) => guardarCapa((ev as L.LayersControlEvent).name));

  const limites = L.latLngBounds([]);
  for (const p of datos.pistas) {
    const d = DIFICULTADES[esDificultad(p.d) ? p.d : 'sin-dato'];
    limites.extend(L.latLngBounds(p.c));
    if (p.a) {
      L.polygon(p.c, { color: d.color, weight: 1, opacity: 0.6, fillOpacity: 0.18, interactive: false }).addTo(mapa);
      continue;
    }
    L.polyline(p.c, { color: '#ffffff', weight: 7, opacity: 0.85, lineCap: 'round', interactive: false }).addTo(mapa);
    const linea = L.polyline(p.c, {
      color: d.color,
      weight: 4,
      lineCap: 'round',
      lineJoin: 'round',
      dashArray: d.discontinua ? '8 7' : undefined,
    }).addTo(mapa);
    const nombre = p.n ? `<b>${esc(p.n)}</b><br>` : '';
    linea.bindTooltip(`${nombre}${esc(d.nombre)} · ${fmtKm(p.l / 1000)}`, { sticky: true, direction: 'top' });
    linea.on('mouseover', () => linea.setStyle({ weight: 7 })).on('mouseout', () => linea.setStyle({ weight: 4 }));
  }
  for (const r of datos.remontes) {
    limites.extend(L.latLngBounds(r.c));
    L.polyline(r.c, { color: '#ffffff', weight: 6, opacity: 0.9, interactive: false }).addTo(mapa);
    const linea = L.polyline(r.c, { color: COLOR_REMONTE, weight: 3, dashArray: '1 6', lineCap: 'round' }).addTo(mapa);
    for (const extremo of [r.c[0], r.c[r.c.length - 1]]) {
      if (extremo)
        L.circleMarker(extremo, {
          radius: 4,
          color: COLOR_REMONTE,
          weight: 2,
          fillColor: '#ffffff',
          fillOpacity: 1,
          interactive: false,
        }).addTo(mapa);
    }
    const tipo = nombreRemonte(r.t);
    const datosRemonte = [tipo, `${fmtN(r.l)} m`, r.cap ? `${fmtN(r.cap)} personas/hora` : ''].filter(Boolean);
    linea.bindTooltip(`${r.n ? `<b>${esc(r.n)}</b><br>` : ''}${esc(datosRemonte.join(' · '))}`, {
      sticky: true,
      direction: 'top',
    });
  }
  if (limites.isValid()) mapa.fitBounds(limites, { padding: [24, 24], maxZoom: 16 });
  else mapa.setView([Number(raiz.dataset.lat), Number(raiz.dataset.lng)], 14);
}
