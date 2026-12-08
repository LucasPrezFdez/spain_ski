// <prevision-tiempo>: previsión de cinco días en la cima y en la base, de Open-Meteo. Se pide al acercarse
// a la pantalla y se pinta con textContent (nada de HTML de fuera).
import { cielo, leerPrevision, urlPrevision, type DiaTiempo } from '../lib/tiempo.ts';
import { cuandoVisible } from './cuando-visible.ts';

const DIA = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric' });
const grados = (n: number) => (Number.isFinite(n) ? `${Math.round(n)}°` : '–');
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, clase = '', texto = '') => {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto) e.textContent = texto;
  return e;
};

class PrevisionTiempo extends HTMLElement {
  connectedCallback(): void {
    this.dataset.estado = 'espera';
    cuandoVisible(this, () => void this.#cargar(), '400px');
  }

  async #cargar(): Promise<void> {
    this.dataset.estado = 'cargando';
    const n = (k: string) => (this.dataset[k] ? Number(this.dataset[k]) : null);
    try {
      const r = await fetch(urlPrevision(n('lat')!, n('lng')!, n('cima')!, n('base')));
      if (!r.ok) throw new Error(String(r.status));
      const p = leerPrevision(await r.json());
      this.#pintar(p.cima, p.base);
      this.dataset.estado = 'listo';
    } catch {
      this.dataset.estado = 'error';
    }
  }

  #pintar(cima: DiaTiempo[], base: DiaTiempo[] | null): void {
    const lista = this.querySelector('[data-dias]')!;
    // Fecha local (no la UTC), en el mismo formato que Open-Meteo
    const hoy = new Date().toLocaleDateString('sv-SE');
    lista.replaceChildren(
      ...cima.map((d, i) => {
        const li = el('li', 'dia');
        const c = cielo(d.codigo);
        li.dataset.cielo = c.tipo;
        const fecha = new Date(`${d.fecha}T12:00:00`);
        li.append(el('p', 'fecha', d.fecha === hoy ? 'Hoy' : DIA.format(fecha)));
        const icono = this.querySelector<HTMLTemplateElement>(`template[data-icono="${c.tipo}"]`);
        if (icono) li.append(icono.content.cloneNode(true));
        li.append(el('p', 'cielo', c.texto));
        const temps = el('p', 'temps num');
        temps.append(el('b', '', grados(d.max)), el('span', '', ` / ${grados(d.min)}`));
        li.append(temps);
        const nieve = Math.round(d.nieve);
        li.append(el('p', nieve > 0 ? 'nieve num' : 'nieve num sin', nieve > 0 ? `${nieve} cm de nieve` : 'Sin nieve'));
        li.append(el('p', 'viento num', `Viento ${Math.round(d.viento)} km/h`));
        const b = base?.[i];
        if (b) li.append(el('p', 'base num', `Base: ${grados(b.max)} / ${grados(b.min)}`));
        return li;
      }),
    );
  }
}

if (!customElements.get('prevision-tiempo')) customElements.define('prevision-tiempo', PrevisionTiempo);
