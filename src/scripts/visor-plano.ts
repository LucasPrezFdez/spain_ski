// <visor-plano>: abre el plano oficial de pistas en un <dialog> modal nativo.
// El navegador se encarga de atrapar el foco, cerrar con Esc y devolver el foco al botón que lo abrió.
// Sin JavaScript, la miniatura es un enlace normal a la imagen.

class VisorPlano extends HTMLElement {
  connectedCallback(): void {
    const abrir = this.querySelector<HTMLAnchorElement>('[data-abrir]');
    const dialogo = this.querySelector<HTMLDialogElement>('dialog');
    const imagen = dialogo?.querySelector<HTMLImageElement>('img[data-src]');
    const lienzo = dialogo?.querySelector<HTMLElement>('.lienzo');
    const zoom = dialogo?.querySelector<HTMLButtonElement>('[data-zoom]');
    if (!abrir || !dialogo || !imagen || !lienzo) return;

    abrir.addEventListener('click', (ev) => {
      if (ev.metaKey || ev.ctrlKey || ev.shiftKey) return; // abrir en otra pestaña sigue funcionando
      ev.preventDefault();
      // La imagen (pesada) solo se pide al abrir el diálogo
      if (!imagen.src) imagen.src = imagen.dataset.src!;
      dialogo.showModal();
    });
    dialogo.querySelector('[data-cerrar]')?.addEventListener('click', () => dialogo.close());
    // Pulsar fuera del cuadro (en el fondo) también cierra
    dialogo.addEventListener('click', (ev) => {
      if (ev.target === dialogo) dialogo.close();
    });
    const alternarZoom = () => {
      const real = lienzo.classList.toggle('real');
      zoom?.setAttribute('aria-pressed', String(real));
    };
    zoom?.addEventListener('click', alternarZoom);
    imagen.addEventListener('click', alternarZoom);
    dialogo.addEventListener('close', () => {
      lienzo.classList.remove('real');
      zoom?.setAttribute('aria-pressed', 'false');
    });
  }
}

if (!customElements.get('visor-plano')) customElements.define('visor-plano', VisorPlano);
