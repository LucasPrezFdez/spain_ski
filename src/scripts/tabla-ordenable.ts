// <tabla-ordenable>: convierte los encabezados marcados con data-ordenable en botones que ordenan la tabla.
// Sin JavaScript queda una tabla normal. El orden se refleja en aria-sort y se anuncia en una región viva.

type Dir = 'ascending' | 'descending';

const FLECHAS =
  '<svg class="flechas" viewBox="0 0 12 16" aria-hidden="true"><path class="arriba" d="M6 1 10.5 6.5h-9z"/><path class="abajo" d="M6 15 1.5 9.5h9z"/></svg>';

class TablaOrdenable extends HTMLElement {
  #aviso: HTMLElement | null = null;

  connectedCallback(): void {
    const tabla = this.querySelector('table');
    if (!tabla) return;
    this.#aviso = this.querySelector('[data-aviso-orden]');
    const cabeceras = [...tabla.querySelectorAll<HTMLTableCellElement>('thead th')];
    cabeceras.forEach((th, columna) => {
      if (!th.hasAttribute('data-ordenable')) return;
      const boton = document.createElement('button');
      boton.type = 'button';
      boton.innerHTML = `<span>${th.innerHTML}</span>${FLECHAS}`;
      th.replaceChildren(boton);
      boton.addEventListener('click', () => {
        // Primera pulsación: el orden natural de la columna (textos A→Z, números de menor a mayor)
        const actual = th.getAttribute('aria-sort');
        const dir: Dir = actual === 'ascending' ? 'descending' : 'ascending';
        this.ordenar(tabla, cabeceras, columna, dir);
      });
    });
    this.classList.add('mejorada');
  }

  ordenar(tabla: HTMLTableElement, cabeceras: HTMLTableCellElement[], columna: number, dir: Dir): void {
    const cuerpo = tabla.tBodies[0];
    if (!cuerpo) return;
    const numerica = cabeceras[columna]?.dataset.tipo === 'numero';
    const valor = (fila: HTMLTableRowElement): string | number | null => {
      const v = fila.cells[columna]?.dataset.valor ?? fila.cells[columna]?.textContent ?? '';
      if (v === '') return null;
      return numerica ? Number(v) : v;
    };
    const filas = [...cuerpo.rows];
    const signo = dir === 'ascending' ? 1 : -1;
    filas.sort((a, b) => {
      const va = valor(a);
      const vb = valor(b);
      // Las filas sin dato van siempre al final, en cualquier dirección
      if (va === null || vb === null) return va === vb ? 0 : va === null ? 1 : -1;
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * signo;
      return String(va).localeCompare(String(vb), 'es', { sensitivity: 'base' }) * signo;
    });
    cuerpo.append(...filas);
    cabeceras.forEach((th, i) => {
      if (i === columna) th.setAttribute('aria-sort', dir);
      else th.removeAttribute('aria-sort');
    });
    if (this.#aviso) {
      const nombre = cabeceras[columna]?.textContent?.trim() ?? '';
      const sentido = numerica
        ? dir === 'ascending'
          ? 'de menor a mayor'
          : 'de mayor a menor'
        : dir === 'ascending'
          ? 'de la A a la Z'
          : 'de la Z a la A';
      this.#aviso.textContent = `Ordenada por ${nombre}, ${sentido}.`;
    }
  }
}

if (!customElements.get('tabla-ordenable')) customElements.define('tabla-ordenable', TablaOrdenable);
