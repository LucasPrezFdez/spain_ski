// <mapa-espana>: mapa de las estaciones en la portada. Leaflet se descarga solo cuando el mapa se acerca
// a la pantalla; mientras tanto guarda el último estado que le pasa la portada y lo pinta al cargar.
import type { Punto } from '../lib/distancia.ts';
import type { ClaveEstado } from '../lib/estado.ts';
import { cuandoVisible } from './cuando-visible.ts';

export interface MarcaMapa {
  id: string;
  nombre: string;
  tipo: 'alpina' | 'nordica' | 'indoor';
  lat: number;
  lng: number;
  clave: ClaveEstado;
  textoEstado: string;
  visible: boolean;
  /** km desde la ubicación del usuario */
  d: number | null;
  precio: number | null;
}

export interface EstadoMapa {
  marcas: MarcaMapa[];
  ubicacion: Punto | null;
  activo: string | null;
}

export type Vista = 'espana' | 'pirineo' | 'cerca';

export interface ApiMapa {
  pintar(estado: EstadoMapa, cambioUbicacion: boolean): void;
  vista(v: Vista): void;
}

export class MapaEspana extends HTMLElement {
  #estado: EstadoMapa = { marcas: [], ubicacion: null, activo: null };
  #api: ApiMapa | null = null;
  #primeraVez = false;

  connectedCallback(): void {
    this.dataset.estado = 'espera';
    this.addEventListener('click', (ev) => {
      const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-vista]');
      if (b) this.#api?.vista(b.dataset.vista as Vista);
    });
    cuandoVisible(this, () => {
      this.dataset.estado = 'cargando';
      import('./mapa-espana-leaflet.ts')
        .then((m) => {
          this.#api = m.crearMapaEspana(this);
          this.dataset.estado = 'listo';
          this.#pintar();
        })
        .catch(() => (this.dataset.estado = 'error'));
    });
  }

  actualizar(cambios: Partial<EstadoMapa>): void {
    this.#estado = { ...this.#estado, ...cambios };
    const cerca = this.querySelector<HTMLElement>('[data-vista="cerca"]');
    if (cerca) cerca.hidden = !this.#estado.ubicacion;
    this.#pintar();
  }

  #pintar(): void {
    if (!this.#api) return;
    const u = this.#estado.ubicacion;
    const clave = u ? `${u.lat},${u.lng}` : '';
    const cambio = clave !== (this.dataset.ubicacion ?? '');
    this.dataset.ubicacion = clave;
    // La primera vez se encuadra siempre: las estaciones o, si se sabe, la ubicación
    const primera = !this.#primeraVez && this.#estado.marcas.length > 0;
    this.#api.pintar(this.#estado, cambio || primera);
    if (primera) this.#primeraVez = true;
  }
}

if (!customElements.get('mapa-espana')) customElements.define('mapa-espana', MapaEspana);
