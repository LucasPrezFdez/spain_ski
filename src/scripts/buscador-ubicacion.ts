// <buscador-ubicacion>: «¿Desde dónde sales?». Combobox con lista de sugerencias (patrón WAI-ARIA
// «combobox con autocompletado de lista»), coordenadas escritas a mano y geolocalización del navegador.
// Emite el evento «ubicacion» con { lat, lng, nombre, origen } cuando el usuario elige un punto.
import ciudades from '../data/ciudades.json';
import type { Punto } from '../lib/distancia.ts';
import { buscarCiudades, ciudadCercana, mensajeErrorGeo, parseCoords, type Ciudad } from '../lib/ubicacion.ts';

export interface Ubicacion extends Punto {
  nombre: string;
  origen: 'ciudad' | 'coordenadas' | 'gps';
}

interface Opcion {
  texto: string;
  detalle: string;
  ubicacion: Ubicacion;
}

const CIUDADES = ciudades as Ciudad[];

class BuscadorUbicacion extends HTMLElement {
  #entrada!: HTMLInputElement;
  #lista!: HTMLUListElement;
  #estado!: HTMLElement;
  #botonGeo: HTMLButtonElement | null = null;
  #limpiar: HTMLButtonElement | null = null;
  #opciones: Opcion[] = [];
  #activa = -1;

  connectedCallback(): void {
    const entrada = this.querySelector<HTMLInputElement>('[role="combobox"]');
    const lista = this.querySelector<HTMLUListElement>('[role="listbox"]');
    const estado = this.querySelector<HTMLElement>('[role="status"]');
    if (!entrada || !lista || !estado) return;
    this.#entrada = entrada;
    this.#lista = lista;
    this.#estado = estado;
    this.#botonGeo = this.querySelector('[data-geo]');
    this.#limpiar = this.querySelector('[data-limpiar]');

    entrada.addEventListener('input', () => this.#sugerir());
    entrada.addEventListener('keydown', (ev) => this.#teclado(ev));
    entrada.addEventListener('blur', () => setTimeout(() => this.#cerrar(), 120));
    // Pulsar una opción: mousedown para que el campo no pierda el foco antes de elegir
    lista.addEventListener('mousedown', (ev) => ev.preventDefault());
    lista.addEventListener('click', (ev) => {
      const li = (ev.target as HTMLElement).closest<HTMLLIElement>('[role="option"]');
      if (li) this.#elegir(Number(li.dataset.indice));
    });
    this.querySelector('form')?.addEventListener('submit', (ev) => {
      ev.preventDefault();
      this.#confirmar();
    });
    this.#limpiar?.addEventListener('click', () => {
      entrada.value = '';
      this.#sugerir();
      entrada.focus();
    });
    if (this.#botonGeo) {
      if ('geolocation' in navigator) this.#botonGeo.addEventListener('click', () => this.#localizar());
      else this.#botonGeo.hidden = true;
    }
  }

  #sugerir(): void {
    const texto = this.#entrada.value;
    if (this.#limpiar) this.#limpiar.hidden = texto === '';
    const coords = parseCoords(texto);
    if (coords === 'fuera') {
      this.#opciones = [];
      this.#avisar('Esas coordenadas quedan fuera de España.');
    } else if (coords) {
      const cerca = ciudadCercana(coords, CIUDADES);
      const nombre = `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`;
      this.#opciones = [
        {
          texto: `Usar las coordenadas ${nombre}`,
          detalle: cerca ? `cerca de ${cerca.n}` : '',
          ubicacion: { ...coords, nombre, origen: 'coordenadas' },
        },
      ];
      this.#avisar('');
    } else {
      this.#opciones = buscarCiudades(texto, CIUDADES).map((c) => ({
        texto: c.n,
        detalle: c.p,
        ubicacion: { lat: c.lat, lng: c.lng, nombre: c.n, origen: 'ciudad' },
      }));
      this.#avisar(
        texto.trim().length >= 2 && !this.#opciones.length
          ? 'No encontramos esa ciudad. Prueba con otra cercana o escribe coordenadas.'
          : '',
      );
    }
    this.#pintar();
  }

  #pintar(): void {
    this.#activa = -1;
    this.#entrada.removeAttribute('aria-activedescendant');
    const id = this.#lista.id;
    this.#lista.replaceChildren(
      ...this.#opciones.map((o, i) => {
        const li = document.createElement('li');
        li.id = `${id}-${i}`;
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', 'false');
        li.dataset.indice = String(i);
        const t = document.createElement('span');
        t.className = 'op-texto';
        t.textContent = o.texto;
        li.append(t);
        if (o.detalle) {
          const d = document.createElement('span');
          d.className = 'op-detalle';
          d.textContent = o.detalle;
          li.append(d);
        }
        return li;
      }),
    );
    const abierta = this.#opciones.length > 0;
    this.#lista.hidden = !abierta;
    this.#entrada.setAttribute('aria-expanded', String(abierta));
  }

  #mover(destino: number): void {
    if (!this.#opciones.length) return;
    const n = this.#opciones.length;
    this.#activa = ((destino % n) + n) % n;
    for (const li of this.#lista.children) {
      const activa = (li as HTMLElement).dataset.indice === String(this.#activa);
      li.setAttribute('aria-selected', String(activa));
      if (activa) {
        this.#entrada.setAttribute('aria-activedescendant', li.id);
        li.scrollIntoView({ block: 'nearest' });
      }
    }
  }

  #teclado(ev: KeyboardEvent): void {
    const abierta = !this.#lista.hidden;
    switch (ev.key) {
      case 'ArrowDown':
        ev.preventDefault();
        if (!abierta) this.#sugerir();
        this.#mover(this.#activa + 1);
        break;
      case 'ArrowUp':
        ev.preventDefault();
        if (abierta) this.#mover(this.#activa - 1);
        break;
      case 'Enter':
        if (abierta && this.#activa >= 0) {
          ev.preventDefault();
          this.#elegir(this.#activa);
        }
        break;
      case 'Escape':
        if (abierta) {
          ev.preventDefault();
          this.#cerrar();
        } else if (this.#entrada.value) {
          ev.preventDefault();
          this.#entrada.value = '';
          this.#sugerir();
        }
        break;
    }
  }

  /** Intro sin opción marcada: se toma la primera sugerencia (o las coordenadas escritas). */
  #confirmar(): void {
    if (!this.#opciones.length) this.#sugerir();
    if (this.#opciones.length) this.#elegir(Math.max(0, this.#activa));
  }

  #elegir(i: number): void {
    const o = this.#opciones[i];
    if (!o) return;
    this.#entrada.value = o.ubicacion.nombre;
    this.#cerrar();
    this.#emitir(o.ubicacion);
  }

  #cerrar(): void {
    this.#lista.hidden = true;
    this.#entrada.setAttribute('aria-expanded', 'false');
    this.#entrada.removeAttribute('aria-activedescendant');
    this.#activa = -1;
  }

  #localizar(): void {
    const boton = this.#botonGeo;
    if (!boton) return;
    const textoBoton = boton.querySelector('[data-texto]');
    const original = textoBoton?.textContent ?? '';
    boton.setAttribute('aria-disabled', 'true');
    if (textoBoton) textoBoton.textContent = 'Localizando…';
    this.#avisar('Buscando tu ubicación…');
    const fin = () => {
      boton.removeAttribute('aria-disabled');
      if (textoBoton) textoBoton.textContent = original;
    };
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        fin();
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        const cerca = ciudadCercana(p, CIUDADES);
        const nombre = cerca ? `Tu ubicación (cerca de ${cerca.n})` : 'Tu ubicación';
        this.#entrada.value = nombre;
        if (this.#limpiar) this.#limpiar.hidden = false;
        this.#emitir({ ...p, nombre, origen: 'gps' });
      },
      (err) => {
        fin();
        this.#avisar(mensajeErrorGeo(err.code));
      },
      { enableHighAccuracy: false, timeout: 12_000, maximumAge: 600_000 },
    );
  }

  #emitir(u: Ubicacion): void {
    this.#avisar(`Mostrando las estaciones más cercanas a ${u.origen === 'gps' ? 'tu ubicación' : u.nombre}.`);
    this.dispatchEvent(new CustomEvent<Ubicacion>('ubicacion', { detail: u, bubbles: true }));
  }

  #avisar(texto: string): void {
    this.#estado.textContent = texto;
  }
}

if (!customElements.get('buscador-ubicacion')) customElements.define('buscador-ubicacion', BuscadorUbicacion);
