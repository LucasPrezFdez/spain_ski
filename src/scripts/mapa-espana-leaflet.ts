// Mapa de España con Leaflet: un cuadro por estación (color del estado), el punto «Tú» y vistas rápidas. Lo carga src/scripts/mapa-espana.ts.
import { CAPAS } from '../lib/capas.ts';
import { distKm } from '../lib/distancia.ts';
import { fmtE, fmtKm } from '../lib/formato.ts';
import { TAMANO_MARCADOR, htmlMarcador, htmlMarcadorUsuario } from '../lib/marcador.ts';
import { L, capaTeselas, crearMapa } from './leaflet-comun.ts';
import type { ApiMapa, EstadoMapa, MarcaMapa, Vista } from './mapa-espana.ts';

const PIRINEO: L.LatLngBoundsExpression = [
  [41.95, -1.25],
  [42.95, 2.55],
];

export function crearMapaEspana(raiz: HTMLElement): ApiMapa {
  const caja = raiz.querySelector<HTMLElement>('[data-mapa]')!;
  caja.querySelector('.sin-mapa')?.remove();
  caja.classList.add('mapa-gris');
  const mapa = crearMapa(caja, {
    minZoom: 5,
    maxZoom: 14,
    maxBounds: [
      [33, -13],
      [46.5, 7],
    ],
  });
  // Vista inicial (la península); la portada encuadra después las estaciones o la ubicación
  mapa.fitBounds([
    [36, -9.4],
    [43.8, 3.3],
  ]);
  capaTeselas(CAPAS.ignBase).addTo(mapa);
  L.control.scale({ imperial: false }).addTo(mapa);
  // Con el mapa cerca caben todos los nombres
  const nombres = () => caja.classList.toggle('con-nombres', mapa.getZoom() >= 9);
  mapa.on('zoomend', nombres);
  // Las vistas rápidas se marcan como pulsadas hasta que se mueve el mapa a mano
  const marcarVista = (v: Vista | null) => {
    for (const b of raiz.querySelectorAll<HTMLElement>('[data-vista]'))
      b.setAttribute('aria-pressed', String(b.dataset.vista === v));
  };
  mapa.on('dragstart', () => marcarVista(null));
  // Avisa a la portada de la estación bajo el puntero, para destacar su fila
  const avisar = (id: string | null) => raiz.dispatchEvent(new CustomEvent('marca-activa', { detail: id }));

  const grupo = L.layerGroup().addTo(mapa);
  const marcadores = new Map<string, { m: L.Marker; clave: string }>();
  let datos = new Map<string, MarcaMapa>();
  let tu: L.Marker | null = null;
  let ultimo: EstadoMapa = { marcas: [], ubicacion: null, activo: null };

  const icono = (x: MarcaMapa, activo: boolean) =>
    L.divIcon({
      html: htmlMarcador({ clave: x.clave, tipo: x.tipo, nombre: x.nombre, activo }),
      className: 'marcador-leaflet',
      iconSize: [TAMANO_MARCADOR.ancho, TAMANO_MARCADOR.alto],
      iconAnchor: [TAMANO_MARCADOR.anclaX, TAMANO_MARCADOR.anclaY],
      popupAnchor: [0, -TAMANO_MARCADOR.alto / 2],
    });

  // Ficha breve al pulsar una chincheta (texto con textContent: nada de HTML de los datos)
  const popup = (id: string): HTMLElement => {
    const x = datos.get(id)!;
    const div = document.createElement('div');
    div.className = 'popup-estacion';
    const a = document.createElement('a');
    a.className = 'nombre';
    a.href = `/estacion/${x.id}/`;
    a.textContent = x.nombre;
    const insignia = document.createElement('span');
    insignia.className = 'insignia';
    insignia.dataset.clave = x.clave;
    insignia.textContent = x.textoEstado;
    const detalle = document.createElement('span');
    detalle.className = 'detalle';
    detalle.textContent = [x.d != null ? `a ${fmtKm(x.d)}` : '', x.precio != null ? `forfait ${fmtE(x.precio)}` : '']
      .filter(Boolean)
      .join(' · ');
    div.append(a, insignia);
    if (detalle.textContent) div.append(detalle);
    return div;
  };

  const encuadrar = (puntos: L.LatLngExpression[], maxZoom: number) => {
    if (puntos.length)
      mapa.fitBounds(L.latLngBounds(puntos), {
        padding: [28, 28],
        maxZoom,
      });
  };

  const api: ApiMapa = {
    pintar(estado, cambioUbicacion) {
      ultimo = estado;
      datos = new Map(estado.marcas.map((x) => [x.id, x]));
      for (const x of estado.marcas) {
        const activo = estado.activo === x.id;
        const clave = `${x.clave}|${activo}`;
        let r = marcadores.get(x.id);
        if (!r) {
          const m = L.marker([x.lat, x.lng], { icon: icono(x, activo), keyboard: false, riseOnHover: true });
          m.bindPopup(() => popup(x.id), { autoPanPadding: [24, 24] });
          m.on('mouseover', () => avisar(x.id));
          m.on('mouseout', () => avisar(null));
          r = { m, clave };
          marcadores.set(x.id, r);
        } else if (r.clave !== clave) {
          r.m.setIcon(icono(x, activo));
          r.clave = clave;
        }
        r.m.setZIndexOffset(activo ? 1000 : 0);
        if (x.visible && !grupo.hasLayer(r.m)) grupo.addLayer(r.m);
        if (!x.visible && grupo.hasLayer(r.m)) grupo.removeLayer(r.m);
      }

      const u = estado.ubicacion;
      if (u && !tu) {
        tu = L.marker([u.lat, u.lng], {
          icon: L.divIcon({
            html: htmlMarcadorUsuario(),
            className: 'marcador-leaflet',
            iconSize: [22, 22],
            iconAnchor: [11, 11],
          }),
          interactive: false,
          keyboard: false,
          zIndexOffset: -500,
        }).addTo(mapa);
      } else if (u && tu) tu.setLatLng([u.lat, u.lng]);
      else if (!u && tu) {
        tu.remove();
        tu = null;
      }
      if (cambioUbicacion) api.vista(u ? 'cerca' : 'espana');
    },

    vista(v: Vista) {
      marcarVista(v);
      if (v === 'pirineo') return void mapa.fitBounds(PIRINEO);
      const visibles = ultimo.marcas.filter((x) => x.visible);
      const u = ultimo.ubicacion;
      if (v === 'cerca' && u) {
        const cerca = [...visibles].sort((a, b) => distKm(u, a) - distKm(u, b)).slice(0, 3);
        return encuadrar([[u.lat, u.lng], ...cerca.map((x): L.LatLngTuple => [x.lat, x.lng])], 9);
      }
      encuadrar(
        (visibles.length ? visibles : ultimo.marcas).map((x): L.LatLngTuple => [x.lat, x.lng]),
        7,
      );
    },
  };

  return api;
}
