// <visor-3d>: muestra el póster y carga el visor (three.js) solo cuando hace falta.
// - Con ratón: al acercarse a la pantalla.
// - En táctil: con «Explorar en 3D», a pantalla completa (para no secuestrar el desplazamiento de la página).
// - Sin WebGL2: se queda el póster con un enlace al mapa 2D.
// - ?captura=1 (pósteres): enseguida, sin interfaz, y marca data-listo cuando está dibujado.
import type { Dificultad } from '../lib/dificultad.ts';
import { cuandoVisible } from '../scripts/cuando-visible.ts';
import { ajustesDe, elegirGama, hayWebGL2 } from './calidad.ts';
import type { Manifiesto } from './tipos.ts';
import type { Visor } from './visor.ts';

const CAPAS_GUARDADAS = 'esqui-es:capas3d';

class Visor3D extends HTMLElement {
  private visor: Visor | null = null;
  private iniciado = false;
  private arranque: Promise<void> | null = null;
  private tactil = matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches;
  private parametros = new URLSearchParams(location.search);
  private captura = this.parametros.get('captura') === '1';
  private ayudaAbierta = false;
  private webgl2: boolean | null = null;

  /**
   * Comprueba WebGL2 la primera vez que hace falta, no al cargar la página: crear el contexto de prueba arranca la
   * GPU y en un móvil bloquea el hilo principal cientos de milisegundos.
   */
  private conWebGL2(): boolean {
    this.webgl2 ??= hayWebGL2();
    if (!this.webgl2) this.dataset.estado = 'sin-webgl';
    return this.webgl2;
  }

  connectedCallback(): void {
    if (typeof WebGL2RenderingContext === 'undefined') {
      this.dataset.estado = 'sin-webgl';
      return;
    }
    this.dataset.estado = 'espera';
    if (this.captura) this.dataset.captura = '1';
    if (this.tactil) this.dataset.tactil = '1';
    this.conectarInterfaz();
    if (this.captura) void this.iniciar();
    else if (!this.tactil) cuandoVisible(this, () => void this.iniciar(), '100px');
  }

  disconnectedCallback(): void {
    this.visor?.destruir();
    this.visor = null;
    this.iniciado = false;
    document.removeEventListener('fullscreenchange', this.alCambiarPantalla);
  }

  private boton(sel: string): HTMLButtonElement | null {
    return this.querySelector<HTMLButtonElement>(sel);
  }

  private conectarInterfaz(): void {
    this.boton('[data-explorar]')?.addEventListener('click', () => {
      if (!this.conWebGL2()) return;
      void this.pantallaCompleta(true);
      void this.iniciar();
    });
    this.boton('[data-reintentar]')?.addEventListener('click', () => {
      this.iniciado = false;
      void this.iniciar();
    });
    this.boton('[data-restablecer]')?.addEventListener('click', () => this.visor?.restablecer());
    this.boton('[data-brujula]')?.addEventListener('click', () => this.visor?.mirarAlNorte());
    this.boton('[data-pantalla]')?.addEventListener(
      'click',
      () => void this.pantallaCompleta(this.dataset.pantalla !== '1'),
    );
    this.boton('[data-cerrar-ficha]')?.addEventListener('click', () => this.visor?.deseleccionar());
    const ayuda = this.querySelector<HTMLElement>('[data-ayuda]');
    const botonAyuda = this.boton('[data-boton-ayuda]');
    const alternarAyuda = (abrir = !this.ayudaAbierta) => {
      this.ayudaAbierta = abrir;
      if (ayuda) ayuda.hidden = !abrir;
      botonAyuda?.setAttribute('aria-expanded', String(abrir));
    };
    botonAyuda?.addEventListener('click', () => alternarAyuda());
    this.querySelector('[data-lienzo]')?.addEventListener('keydown', (e) => {
      const k = (e as KeyboardEvent).key;
      if (k === '?') alternarAyuda();
      if (k === 'Escape' && this.ayudaAbierta) alternarAyuda(false);
    });
    for (const b of this.querySelectorAll<HTMLButtonElement>('[data-escena]'))
      b.addEventListener('click', () => {
        if (b.getAttribute('aria-pressed') !== 'true') void this.visor?.cambiarEscena(b.dataset.escena!);
      });

    // Capas: casillas guardadas entre visitas
    let guardadas: Record<string, boolean> = {};
    try {
      guardadas = JSON.parse(localStorage.getItem(CAPAS_GUARDADAS) ?? '{}') as Record<string, boolean>;
    } catch {
      /* sin almacenamiento */
    }
    // Cada zona tiene su leyenda: la misma casilla puede estar varias veces y todas cambian a la vez
    const iguales = (atributo: string, valor: string, si: boolean) => {
      for (const o of this.querySelectorAll<HTMLInputElement>(`[${atributo}="${valor}"]`)) o.checked = si;
    };
    for (const c of this.querySelectorAll<HTMLInputElement>('[data-capa]')) {
      if (guardadas[c.dataset.capa!] === false) c.checked = false;
      c.addEventListener('change', () => {
        iguales('data-capa', c.dataset.capa!, c.checked);
        this.visor?.capa(c.dataset.capa!, c.checked);
        guardadas[c.dataset.capa!] = c.checked;
        try {
          localStorage.setItem(CAPAS_GUARDADAS, JSON.stringify(guardadas));
        } catch {
          /* sin almacenamiento */
        }
      });
    }
    // Dificultades de la leyenda: no se guardan, cada estación empieza con todas
    for (const c of this.querySelectorAll<HTMLInputElement>('[data-dificultad]'))
      c.addEventListener('change', () => {
        iguales('data-dificultad', c.dataset.dificultad!, c.checked);
        this.visor?.dificultad(c.dataset.dificultad as Dificultad, c.checked);
      });
    // La leyenda de la zona que se ve
    this.addEventListener('visor:escena', (e) => {
      const id = (e as CustomEvent<string>).detail;
      for (const f of this.querySelectorAll<HTMLElement>('[data-leyenda-escena]'))
        f.hidden = f.dataset.leyendaEscena !== id;
    });
    // En pantallas pequeñas, la leyenda empieza plegada para dejar ver el mapa
    const leyenda = this.querySelector<HTMLDetailsElement>('[data-leyenda]');
    if (leyenda && (this.tactil || matchMedia('(max-width: 40rem)').matches)) leyenda.open = false;
    document.addEventListener('fullscreenchange', this.alCambiarPantalla);
    this.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.dataset.pantalla === '1' && !document.fullscreenElement)
        void this.pantallaCompleta(false);
    });
  }

  private alCambiarPantalla = (): void => {
    const dentro = document.fullscreenElement === this;
    if (!dentro && this.dataset.pantalla === '1' && !this.classList.contains('v3-fija')) this.marcarPantalla(false);
  };

  private marcarPantalla(si: boolean): void {
    if (si) this.dataset.pantalla = '1';
    else delete this.dataset.pantalla;
    this.boton('[data-pantalla]')?.setAttribute('aria-pressed', String(si));
    const texto = this.querySelector('[data-pantalla] [data-texto]');
    if (texto) texto.textContent = si ? 'Salir de pantalla completa' : 'Pantalla completa';
    this.visor?.ajustarInteraccion();
  }

  /** Pantalla completa con la API del navegador o, donde no la hay (iPhone), fijando el visor sobre la página. */
  private async pantallaCompleta(si: boolean): Promise<void> {
    if (si) {
      if (this.requestFullscreen && document.fullscreenEnabled) {
        try {
          await this.requestFullscreen({ navigationUI: 'hide' });
          this.marcarPantalla(true);
          return;
        } catch {
          /* se usa la alternativa */
        }
      }
      this.classList.add('v3-fija');
      document.documentElement.classList.add('v3-sin-desplazar');
      this.marcarPantalla(true);
    } else {
      if (document.fullscreenElement === this) await document.exitFullscreen().catch(() => undefined);
      this.classList.remove('v3-fija');
      document.documentElement.classList.remove('v3-sin-desplazar');
      this.marcarPantalla(false);
    }
    this.visor?.redibujar();
  }

  /**
   * Elige una pista o un remonte desde fuera (la lista de la ficha): arranca el visor si hace falta, cambia de
   * escena si está en otra y lo trae a la vista.
   */
  async seleccionar(nombre: string, tipo: 'pista' | 'remonte', dificultad?: string): Promise<boolean> {
    if (!this.conWebGL2()) return false;
    if (this.tactil && this.dataset.pantalla !== '1') void this.pantallaCompleta(true);
    else
      this.scrollIntoView({
        block: 'center',
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      });
    await this.iniciar();
    const visor = this.visor;
    if (!visor) return false;
    if (visor.seleccionarPorNombre(nombre, tipo, dificultad)) return true;
    for (const b of this.querySelectorAll<HTMLButtonElement>('[data-escena]')) {
      if (b.getAttribute('aria-pressed') === 'true') continue;
      await visor.cambiarEscena(b.dataset.escena!);
      if (visor.seleccionarPorNombre(nombre, tipo, dificultad)) return true;
    }
    return false;
  }

  private iniciar(): Promise<void> {
    if (!this.iniciado || !this.arranque) this.arranque = this.arrancar();
    return this.arranque;
  }

  private async arrancar(): Promise<void> {
    this.iniciado = true;
    if (!this.conWebGL2()) return;
    this.dataset.estado = 'cargando';
    try {
      const [{ crearVisor }, manifiesto] = await Promise.all([
        import('./visor.ts'),
        fetch(this.dataset.manifiesto!).then((r) => {
          if (!r.ok) throw new Error(String(r.status));
          return r.json() as Promise<Manifiesto>;
        }),
      ]);
      const gama = elegirGama(this.parametros.get('gama'));
      this.dataset.gama = gama;
      const ajustes = ajustesDe(this.captura ? 'alta' : gama);
      this.visor = await crearVisor(this, {
        manifiesto,
        ajustes,
        captura: this.captura,
        depuracion: this.parametros.get('depuracion') === '1',
        movimientoReducido: matchMedia('(prefers-reduced-motion: reduce)').matches || this.captura,
        escena: this.parametros.get('escena'),
        interactivo: () => !this.tactil || this.dataset.pantalla === '1',
      });
      for (const c of this.querySelectorAll<HTMLInputElement>('[data-capa]'))
        if (!c.checked) this.visor.capa(c.dataset.capa!, false);
      for (const c of this.querySelectorAll<HTMLInputElement>('[data-dificultad]'))
        if (!c.checked) this.visor.dificultad(c.dataset.dificultad as Dificultad, false);
    } catch (e) {
      console.error('[visor 3D]', e);
      this.dataset.estado = 'error';
      this.iniciado = false;
    }
  }
}

if (!customElements.get('visor-3d')) customElements.define('visor-3d', Visor3D);
