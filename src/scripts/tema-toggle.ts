// <tema-toggle>: elige entre el tema del sistema, claro u oscuro y lo recuerda en este navegador.
// El tema guardado se aplica antes de pintar con un script en línea en Base.astro (sin parpadeo).

export type Tema = 'sistema' | 'claro' | 'oscuro';
export const CLAVE_TEMA = 'esqui-es:tema';

export function temaGuardado(): Tema {
  try {
    const t = localStorage.getItem(CLAVE_TEMA);
    return t === 'claro' || t === 'oscuro' ? t : 'sistema';
  } catch {
    return 'sistema';
  }
}

export function aplicarTema(t: Tema): void {
  const raiz = document.documentElement;
  if (t === 'sistema') delete raiz.dataset.tema;
  else raiz.dataset.tema = t;
  try {
    if (t === 'sistema') localStorage.removeItem(CLAVE_TEMA);
    else localStorage.setItem(CLAVE_TEMA, t);
  } catch {
    // Almacenamiento bloqueado (modo privado estricto): el tema dura lo que la página
  }
}

class TemaToggle extends HTMLElement {
  connectedCallback(): void {
    const actual = temaGuardado();
    for (const r of this.querySelectorAll<HTMLInputElement>('input[type="radio"]')) r.checked = r.value === actual;
    this.addEventListener('change', (ev) => {
      const r = ev.target as HTMLInputElement;
      if (r.checked) aplicarTema(r.value as Tema);
    });
    // Sin JavaScript el selector no haría nada, así que solo se muestra cuando funciona
    this.hidden = false;
  }
}

if (!customElements.get('tema-toggle')) customElements.define('tema-toggle', TemaToggle);
