// <mapa-pistas>: el trazado de pistas y remontes de OpenStreetMap sobre un mapa topográfico.
// Leaflet, su CSS y los datos se piden solo cuando el mapa se acerca a la pantalla.
import { cuandoVisible } from './cuando-visible.ts';

class MapaPistas extends HTMLElement {
  connectedCallback(): void {
    this.dataset.estado = 'espera';
    cuandoVisible(this, () => {
      this.dataset.estado = 'cargando';
      import('./mapa-pistas-leaflet.ts')
        .then((m) => m.pintarPistas(this))
        .then(() => (this.dataset.estado = 'listo'))
        .catch(() => (this.dataset.estado = 'error'));
    });
  }
}

if (!customElements.get('mapa-pistas')) customElements.define('mapa-pistas', MapaPistas);
