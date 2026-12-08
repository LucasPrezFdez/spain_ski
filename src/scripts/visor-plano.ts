// <visor-plano>: el plano oficial de pistas en un diálogo a pantalla completa.
// Se mueve arrastrando (con inercia al soltar) y se acerca con la rueda, pellizcando, con doble clic
// o doble toque, con los botones o con el teclado (flechas, + − y 0 para verlo entero).
// El <dialog> nativo atrapa el foco, cierra con Esc y lo devuelve al enlace. Sin JavaScript,
// la miniatura es un enlace normal a la imagen.

const FACTOR_BOTON = 1.6;
const FACTOR_TECLA = 1.3;
const PASO_TECLA = 90; // px por pulsación de flecha (el triple con Mayús)
const DOBLE_TOQUE_MS = 320;
const DOBLE_TOQUE_PX = 30;
const UMBRAL_ARRASTRE = 6;
const DURACION = 240;

interface Punto {
  x: number;
  y: number;
}
interface Vista {
  s: number;
  x: number;
  y: number;
}

const sinMovimiento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

class VisorPlano extends HTMLElement {
  #dialogo!: HTMLDialogElement;
  #lienzo!: HTMLElement;
  #img!: HTMLImageElement;
  #nivel: HTMLElement | null = null;
  #acercar: HTMLButtonElement | null = null;
  #alejar: HTMLButtonElement | null = null;

  // Vista: la imagen (a su tamaño natural) se escala por s y su esquina queda en (x, y) del lienzo
  #v: Vista = { s: 1, x: 0, y: 0 };
  #destino: Vista | null = null;
  #ancho = 0;
  #alto = 0;
  #w = 0;
  #h = 0;
  #min = 1;
  #max = 2;

  #punteros = new Map<number, Punto>();
  #pinza: { d: number; c: Punto } | null = null;
  #inicio = { x: 0, y: 0, movido: false };
  #ultimoToque = { t: -Infinity, x: 0, y: 0 };
  #rastro: { x: number; y: number; t: number }[] = [];
  #anim = 0;
  #cuadro = 0;

  connectedCallback(): void {
    const abrir = this.querySelector<HTMLAnchorElement>('[data-abrir]');
    const dialogo = this.querySelector('dialog');
    const lienzo = this.querySelector<HTMLElement>('[data-lienzo]');
    const img = lienzo?.querySelector<HTMLImageElement>('img[data-src]');
    if (!abrir || !dialogo || !lienzo || !img) return;
    this.#dialogo = dialogo;
    this.#lienzo = lienzo;
    this.#img = img;
    this.#nivel = this.querySelector('[data-nivel]');
    this.#acercar = this.querySelector('[data-acercar]');
    this.#alejar = this.querySelector('[data-alejar]');

    abrir.addEventListener('click', (ev) => {
      if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button !== 0) return; // abrir en otra pestaña sigue funcionando
      ev.preventDefault();
      this.#abrir();
    });
    dialogo.querySelector('[data-cerrar]')?.addEventListener('click', () => dialogo.close());
    dialogo.addEventListener('close', () => this.#soltarTodo());
    img.addEventListener('load', () => this.#cargada());
    img.addEventListener('error', () => (lienzo.dataset.estado = 'fallo'));

    this.#acercar?.addEventListener('click', () => this.#zoomCentro(FACTOR_BOTON));
    this.#alejar?.addEventListener('click', () => this.#zoomCentro(1 / FACTOR_BOTON));
    this.querySelector('[data-ajustar]')?.addEventListener('click', () => this.#ajustar(true));

    lienzo.addEventListener('pointerdown', (ev) => this.#abajo(ev));
    lienzo.addEventListener('pointermove', (ev) => this.#mueve(ev));
    lienzo.addEventListener('pointerup', (ev) => this.#arriba(ev, false));
    lienzo.addEventListener('pointercancel', (ev) => this.#arriba(ev, true));
    lienzo.addEventListener('wheel', (ev) => this.#rueda(ev), { passive: false });
    lienzo.addEventListener('gesturestart', (ev) => ev.preventDefault()); // Safari: que no amplíe la página
    dialogo.addEventListener('keydown', (ev) => this.#tecla(ev));
    new ResizeObserver(() => this.#medir()).observe(lienzo);
  }

  // ---------- Abrir y cargar ----------

  #abrir(): void {
    // La imagen (pesada) solo se pide al abrir el diálogo por primera vez
    if (!this.#img.getAttribute('src')) {
      this.#lienzo.dataset.estado = 'cargando';
      this.#img.src = this.#img.dataset.src!;
    }
    this.#dialogo.showModal();
    this.#medir();
    if (this.#lienzo.dataset.estado === 'listo') this.#ajustar(false);
  }

  #cargada(): void {
    // Un SVG sin tamaño propio da 0: se le supone uno razonable
    this.#ancho = this.#img.naturalWidth || 2000;
    this.#alto = this.#img.naturalHeight || 1250;
    this.#img.style.width = `${this.#ancho}px`;
    this.#img.style.height = `${this.#alto}px`;
    this.#lienzo.dataset.estado = 'listo';
    this.#medir();
    this.#ajustar(false);
  }

  #medir(): void {
    const estabaAjustado = Math.abs(this.#v.s - this.#min) < 1e-4;
    this.#w = this.#lienzo.clientWidth;
    this.#h = this.#lienzo.clientHeight;
    if (!this.#ancho || !this.#w || !this.#h) return;
    this.#min = Math.min(this.#w / this.#ancho, this.#h / this.#alto);
    // Hasta 1,5 veces su tamaño real (más se ve borroso), o el doble de la vista entera si la imagen es pequeña
    this.#max = Math.max(this.#min * 2, 1.5);
    // Si se veía entero (p. ej. al girar el móvil), sigue viéndose entero
    if (estabaAjustado) this.#ajustar(false);
    else this.#poner(this.#limitar(this.#v));
  }

  // ---------- Vista ----------

  #limitar(v: Vista): Vista {
    const s = Math.min(this.#max, Math.max(this.#min, v.s));
    const iw = this.#ancho * s;
    const ih = this.#alto * s;
    // Más pequeña que el lienzo: centrada. Más grande: sin dejar huecos en los bordes
    const x = iw <= this.#w ? (this.#w - iw) / 2 : Math.min(0, Math.max(this.#w - iw, v.x));
    const y = ih <= this.#h ? (this.#h - ih) / 2 : Math.min(0, Math.max(this.#h - ih, v.y));
    return { s, x, y };
  }

  #poner(v: Vista): void {
    this.#v = v;
    if (!this.#cuadro) {
      this.#cuadro = requestAnimationFrame(() => {
        this.#cuadro = 0;
        this.#pintar();
      });
    }
  }

  #pintar(): void {
    const { s, x, y } = this.#v;
    this.#img.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
    if (this.#nivel) this.#nivel.textContent = `${Math.round(s * 100)} %`;
    this.#acercar?.setAttribute('aria-disabled', String(s >= this.#max - 1e-4));
    this.#alejar?.setAttribute('aria-disabled', String(s <= this.#min + 1e-4));
  }

  /** La vista de la que parten los botones y teclas: la de destino si hay una animación en curso */
  #base(): Vista {
    return this.#destino ?? this.#v;
  }

  #zoomEn(factor: number, cx: number, cy: number, animado: boolean): void {
    const base = this.#base();
    const s = Math.min(this.#max, Math.max(this.#min, base.s * factor));
    const k = s / base.s;
    const destino = this.#limitar({ s, x: cx - (cx - base.x) * k, y: cy - (cy - base.y) * k });
    if (animado) this.#animar(destino);
    else {
      this.#pararAnimacion();
      this.#poner(destino);
    }
  }

  #zoomCentro(factor: number): void {
    this.#zoomEn(factor, this.#w / 2, this.#h / 2, true);
  }

  #ajustar(animado: boolean): void {
    const destino = this.#limitar({ s: this.#min, x: 0, y: 0 });
    if (animado) this.#animar(destino);
    else {
      this.#pararAnimacion();
      this.#poner(destino);
    }
  }

  #desplazar(dx: number, dy: number): void {
    const base = this.#base();
    this.#animar(this.#limitar({ s: base.s, x: base.x + dx, y: base.y + dy }));
  }

  #animar(destino: Vista): void {
    this.#pararAnimacion();
    if (sinMovimiento()) {
      this.#poner(destino);
      return;
    }
    const desde = { ...this.#v };
    const k = destino.s / desde.s;
    // Punto de la pantalla que no se mueve durante el zoom, para que acercarse no «resbale»
    const fijo =
      Math.abs(1 - k) > 1e-3
        ? { x: (destino.x - desde.x * k) / (1 - k), y: (destino.y - desde.y * k) / (1 - k) }
        : null;
    const t0 = performance.now();
    this.#destino = destino;
    const paso = (t: number) => {
      const p = Math.min(1, (t - t0) / DURACION);
      const e = 1 - (1 - p) ** 3;
      const s = desde.s * k ** e;
      this.#v = fijo
        ? { s, x: fijo.x - (fijo.x - desde.x) * (s / desde.s), y: fijo.y - (fijo.y - desde.y) * (s / desde.s) }
        : { s, x: desde.x + (destino.x - desde.x) * e, y: desde.y + (destino.y - desde.y) * e };
      if (p >= 1) {
        this.#v = destino;
        this.#destino = null;
        this.#anim = 0;
      } else this.#anim = requestAnimationFrame(paso);
      this.#pintar();
    };
    this.#anim = requestAnimationFrame(paso);
  }

  #pararAnimacion(): void {
    if (this.#anim) cancelAnimationFrame(this.#anim);
    this.#anim = 0;
    this.#destino = null;
  }

  // ---------- Arrastre, pellizco y doble toque ----------

  #local(ev: MouseEvent): Punto {
    const r = this.#lienzo.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  }

  #medirPinza(): { d: number; c: Punto } {
    const [a, b] = [...this.#punteros.values()] as [Punto, Punto];
    return { d: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)), c: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  }

  #abajo(ev: PointerEvent): void {
    if (this.#lienzo.dataset.estado !== 'listo') return;
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    this.#pararAnimacion();
    this.#lienzo.setPointerCapture(ev.pointerId);
    const p = this.#local(ev);
    this.#punteros.set(ev.pointerId, p);
    if (this.#punteros.size === 1) {
      this.#inicio = { ...p, movido: false };
      this.#rastro = [{ ...p, t: ev.timeStamp }];
    } else {
      this.#inicio.movido = true; // con dos dedos ya no es un toque
      this.#pinza = this.#medirPinza();
    }
    this.#lienzo.dataset.arrastrando = '';
  }

  #mueve(ev: PointerEvent): void {
    const antes = this.#punteros.get(ev.pointerId);
    if (!antes) return;
    const p = this.#local(ev);
    this.#punteros.set(ev.pointerId, p);
    if (this.#punteros.size === 1) {
      if (Math.hypot(p.x - this.#inicio.x, p.y - this.#inicio.y) > UMBRAL_ARRASTRE) this.#inicio.movido = true;
      this.#poner(this.#limitar({ s: this.#v.s, x: this.#v.x + p.x - antes.x, y: this.#v.y + p.y - antes.y }));
      this.#rastro.push({ ...p, t: ev.timeStamp });
      while (this.#rastro.length > 2 && ev.timeStamp - this.#rastro[0]!.t > 120) this.#rastro.shift();
    } else if (this.#pinza) {
      // Pellizco: zoom alrededor del punto medio entre los dedos, que además arrastra el plano
      const ahora = this.#medirPinza();
      const v = this.#v;
      const s = Math.min(this.#max, Math.max(this.#min, (v.s * ahora.d) / this.#pinza.d));
      const k = s / v.s;
      this.#poner(
        this.#limitar({ s, x: ahora.c.x - (this.#pinza.c.x - v.x) * k, y: ahora.c.y - (this.#pinza.c.y - v.y) * k }),
      );
      this.#pinza = ahora;
    }
  }

  #arriba(ev: PointerEvent, cancelado: boolean): void {
    if (!this.#punteros.delete(ev.pointerId)) return;
    if (this.#punteros.size >= 2) {
      this.#pinza = this.#medirPinza();
      return;
    }
    if (this.#punteros.size === 1) {
      // De dos dedos a uno: se sigue arrastrando con el que queda, sin saltos
      this.#pinza = null;
      const [p] = [...this.#punteros.values()] as [Punto];
      this.#rastro = [{ ...p, t: ev.timeStamp }];
      return;
    }
    delete this.#lienzo.dataset.arrastrando;
    this.#pinza = null;
    if (cancelado) return;
    if (!this.#inicio.movido) this.#toque(this.#local(ev), ev.timeStamp);
    else this.#inercia(ev.timeStamp);
  }

  #toque(p: Punto, t: number): void {
    const u = this.#ultimoToque;
    if (t - u.t < DOBLE_TOQUE_MS && Math.hypot(p.x - u.x, p.y - u.y) < DOBLE_TOQUE_PX) {
      this.#ultimoToque = { t: -Infinity, x: 0, y: 0 };
      // Doble toque: acerca ahí; si ya está al máximo, vuelve a verlo entero
      if (this.#v.s >= this.#max - 1e-4) this.#ajustar(true);
      else this.#zoomEn(2, p.x, p.y, true);
    } else this.#ultimoToque = { t, ...p };
  }

  #inercia(t: number): void {
    if (sinMovimiento()) return;
    const r = this.#rastro.filter((m) => t - m.t < 100);
    const a = r[0];
    const b = r[r.length - 1];
    if (!a || !b || b.t <= a.t) return;
    let vx = (b.x - a.x) / (b.t - a.t); // px/ms
    let vy = (b.y - a.y) / (b.t - a.t);
    if (Math.hypot(vx, vy) < 0.25) return;
    let anterior = performance.now();
    const paso = (ahora: number) => {
      const dt = Math.min(32, ahora - anterior);
      anterior = ahora;
      const antes = this.#v;
      const v = this.#limitar({ s: antes.s, x: antes.x + vx * dt, y: antes.y + vy * dt });
      if (v.x === antes.x) vx = 0; // contra el borde se frena en seco
      if (v.y === antes.y) vy = 0;
      this.#v = v;
      this.#pintar();
      const roce = 0.94 ** (dt / 16);
      vx *= roce;
      vy *= roce;
      this.#anim = Math.hypot(vx, vy) > 0.02 ? requestAnimationFrame(paso) : 0;
    };
    this.#anim = requestAnimationFrame(paso);
  }

  #soltarTodo(): void {
    this.#pararAnimacion();
    this.#punteros.clear();
    this.#pinza = null;
    delete this.#lienzo.dataset.arrastrando;
  }

  // ---------- Rueda y teclado ----------

  #rueda(ev: WheelEvent): void {
    ev.preventDefault();
    if (this.#lienzo.dataset.estado !== 'listo') return;
    const m = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? this.#h : 1;
    const dx = ev.deltaX * m;
    const dy = ev.deltaY * m;
    // Deslizar en horizontal con dos dedos en un panel táctil mueve el plano
    if (!ev.ctrlKey && Math.abs(dx) > Math.abs(dy)) {
      this.#pararAnimacion();
      this.#poner(this.#limitar({ s: this.#v.s, x: this.#v.x - dx, y: this.#v.y - dy }));
      return;
    }
    // Rueda: acerca hacia el puntero. Con Ctrl llega el pellizco de un panel táctil, más fino
    const p = this.#local(ev);
    this.#zoomEn(Math.exp(-dy * (ev.ctrlKey ? 0.01 : 0.002)), p.x, p.y, false);
  }

  #tecla(ev: KeyboardEvent): void {
    if (ev.altKey || ev.metaKey || ev.ctrlKey || this.#lienzo.dataset.estado !== 'listo') return;
    const paso = PASO_TECLA * (ev.shiftKey ? 3 : 1);
    switch (ev.key) {
      case '+':
      case '=':
        this.#zoomCentro(FACTOR_TECLA);
        break;
      case '-':
      case '_':
        this.#zoomCentro(1 / FACTOR_TECLA);
        break;
      case '0':
        this.#ajustar(true);
        break;
      case 'ArrowLeft':
        this.#desplazar(paso, 0);
        break;
      case 'ArrowRight':
        this.#desplazar(-paso, 0);
        break;
      case 'ArrowUp':
        this.#desplazar(0, paso);
        break;
      case 'ArrowDown':
        this.#desplazar(0, -paso);
        break;
      default:
        return;
    }
    ev.preventDefault();
  }
}

if (!customElements.get('visor-plano')) customElements.define('visor-plano', VisorPlano);
