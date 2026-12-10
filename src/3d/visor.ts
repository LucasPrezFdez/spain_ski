// Visor 3D de una estación: monta la escena (terreno, pistas, remontes, árboles, edificios y nombres), los controles
// de cámara y la interfaz. Solo dibuja cuando algo cambia. Lo carga <visor-3d> (arranque.ts) bajo demanda.
import {
  DirectionalLight,
  HemisphereLight,
  LinearFilter,
  LinearMipmapLinearFilter,
  MOUSE,
  type Material,
  type Mesh,
  type Object3D,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Texture,
  TOUCH,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import type { Dificultad } from '../lib/dificultad.ts';
import { norm } from '../lib/texto.ts';
import { crearArboles } from './arboles.ts';
import type { Ajustes } from './calidad.ts';
import { encuadreDe, escalaRedonda, interpolar, metrosPorPixel, posicionDe, type Encuadre } from './camara.ts';
import { cargarEscena, cargarImagen, type DatosEscena } from './carga.ts';
import { crearEdificios } from './edificios.ts';
import { encuadreInicial, muestrear } from './encuadre.ts';
import { crearEtiquetas, type ClaseEtiqueta, type Etiquetas } from './etiquetas.ts';
import { crearPistas, dificultadDe, type CapaPistas } from './pistas.ts';
import { altura, dentro } from './relieve.ts';
import { crearRemontes, type CapaRemontes } from './remontes.ts';
import { alturaMalla, crearTerreno, crearZocalo, zocalo } from './terreno.ts';
import { fichaPista, fichaRemonte, type TextoFicha } from './textos.ts';
import type { EscenaManifiesto, Manifiesto, PistaVector, RemonteVector } from './tipos.ts';

export interface OpcionesVisor {
  manifiesto: Manifiesto;
  ajustes: Ajustes;
  /** Para los pósteres: sin interfaz, con la lámina grande y avisando cuando está listo */
  captura: boolean;
  depuracion: boolean;
  movimientoReducido: boolean;
  escena?: string | null;
  /** Interacción completa (en táctil, solo a pantalla completa) */
  interactivo: () => boolean;
}

export interface Visor {
  cambiarEscena(id: string): Promise<void>;
  restablecer(): void;
  mirarAlNorte(): void;
  capa(nombre: string, visible: boolean): void;
  /** Muestra u oculta las pistas de una dificultad, con sus nombres */
  dificultad(d: Dificultad, visible: boolean): void;
  ajustarInteraccion(): void;
  /** Elige la pista (con su dificultad, si se da) o el remonte con ese nombre; false si no está en la escena */
  seleccionarPorNombre(nombre: string, tipo: 'pista' | 'remonte', dificultad?: string): boolean;
  deseleccionar(): void;
  redibujar(): void;
  destruir(): void;
}

interface Montada {
  esc: EscenaManifiesto;
  datos: DatosEscena;
  objetos: Object3D[];
  pistas: CapaPistas;
  remontes: CapaRemontes;
  etiquetas: Etiquetas;
  lamina: Texture;
  terreno: Mesh;
  inicial: Encuadre;
  grande: 'no' | 'pidiendo' | 'puesta';
}

const FOV = 36;
const INCLINACION_INICIAL = 34;
const INCLINACION_ALTA = 52;
const INCLINACION_MIN = 12;
const ALTURA_MIN = 70;

const q = <T extends Element>(raiz: Element, sel: string) => raiz.querySelector<T>(sel);

export async function crearVisor(raiz: HTMLElement, op: OpcionesVisor): Promise<Visor> {
  const lienzo = q<HTMLElement>(raiz, '[data-lienzo]')!;
  const capaEtiquetas = q<HTMLElement>(raiz, '[data-etiquetas]')!;
  const ficha = q<HTMLElement>(raiz, '[data-ficha]');
  const brujula = q<HTMLElement>(raiz, '[data-brujula]');
  const escala = q<HTMLElement>(raiz, '[data-escala]');
  const aviso = q<HTMLElement>(raiz, '[data-aviso]');
  const depuracion = op.depuracion ? document.createElement('pre') : null;
  if (depuracion) {
    depuracion.className = 'v3-depuracion';
    raiz.querySelector('[data-marco]')?.append(depuracion);
  }

  const renderer = new WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: op.captura,
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, op.ajustes.maxPixeles));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  lienzo.append(renderer.domElement);

  const escena = new Scene();
  const camara = new PerspectiveCamera(FOV, 1, 5, 100000);
  camara.up.set(0, 0, 1);
  // Luz del noroeste, como la del sombreado de la lámina
  const sol = new DirectionalLight(0xffffff, 2.2);
  sol.position.set(-0.54, 0.54, 0.64);
  escena.add(sol, new HemisphereLight(0xffffff, 0x9aa7b8, 1.5));

  const controles = new MapControls(camara, renderer.domElement);
  controles.enableDamping = !op.movimientoReducido;
  controles.dampingFactor = 0.12;
  controles.screenSpacePanning = false;
  controles.zoomToCursor = true;
  controles.maxPolarAngle = ((90 - INCLINACION_MIN) * Math.PI) / 180;
  controles.mouseButtons = { LEFT: MOUSE.PAN, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.ROTATE };
  controles.touches = { ONE: TOUCH.PAN, TWO: TOUCH.DOLLY_ROTATE };
  controles.keys = { LEFT: '', UP: '', RIGHT: '', BOTTOM: '' };

  let actual: Montada | null = null;
  let carga: AbortController | null = null;
  let destruido = false;
  const anchoLinea = op.captura ? 1.15 : 1;

  // ——— Dibujo bajo demanda ———
  let pedido = false;
  let animacion: { desde: Encuadre; hasta: Encuadre; inicio: number; dur: number } | null = null;
  const pedir = () => {
    if (!pedido && !destruido) {
      pedido = true;
      requestAnimationFrame(cuadro);
    }
  };
  let ultimo = performance.now(),
    fps = 0;
  function cuadro(t: number) {
    pedido = false;
    if (destruido) return;
    if (animacion) {
      const f = Math.min(1, (t - animacion.inicio) / animacion.dur);
      const s = f < 0.5 ? 4 * f * f * f : 1 - (-2 * f + 2) ** 3 / 2;
      colocar(interpolar(animacion.desde, animacion.hasta, s));
      if (f >= 1) animacion = null;
      pedir();
    }
    if (controles.update()) pedir();
    dibujar();
    fps = 0.9 * fps + 0.1 * (1000 / Math.max(1, t - ultimo));
    ultimo = t;
  }

  function colocar(e: Encuadre) {
    controles.target.copy(e.objetivo);
    camara.position.copy(posicionDe(e));
    camara.lookAt(e.objetivo);
  }

  /** Mantiene el objetivo dentro de la escena y la cámara por encima del suelo. */
  function limitar() {
    if (!actual) return;
    const r = actual.datos.relieve;
    const t = controles.target;
    const cx = Math.min(Math.max(t.x, r.x0), r.x0 + (r.nx - 1) * r.celda);
    const cy = Math.min(Math.max(t.y, r.y0), r.y0 + (r.ny - 1) * r.celda);
    if (cx !== t.x || cy !== t.y) {
      camara.position.x += cx - t.x;
      camara.position.y += cy - t.y;
      t.x = cx;
      t.y = cy;
    }
    t.z = altura(r, t.x, t.y);
    const p = camara.position;
    const suelo = dentro(r, p.x, p.y) ? altura(r, p.x, p.y) : actual.esc.cotas.min;
    if (p.z < suelo + ALTURA_MIN) p.z = suelo + ALTURA_MIN;
  }

  function dibujar() {
    const caja = lienzo.getBoundingClientRect();
    const ancho = Math.max(1, Math.round(caja.width)),
      alto = Math.max(1, Math.round(caja.height));
    const tam = renderer.getSize(new Vector2());
    if (tam.x !== ancho || tam.y !== alto) {
      renderer.setSize(ancho, alto, false);
      camara.aspect = ancho / alto;
    }
    if (actual) {
      const r = actual.datos.relieve;
      const p = camara.position;
      const sobreSuelo = p.z - (dentro(r, p.x, p.y) ? altura(r, p.x, p.y) : actual.esc.cotas.min);
      camara.near = Math.min(Math.max(sobreSuelo * 0.25, 2), 400);
      camara.far = Math.max(r.nx, r.ny) * r.celda * 8;
      camara.updateProjectionMatrix();
      actual.etiquetas.actualizar(camara, ancho, alto);
      const e = encuadreDe(camara, controles.target);
      if (brujula) brujula.style.setProperty('--giro', `${-e.rumbo}deg`);
      if (escala) {
        const s = escalaRedonda(metrosPorPixel(camara, e.distancia, alto));
        escala.style.setProperty('--ancho', `${s.px}px`);
        escala.textContent = s.texto;
      }
      if (
        op.ajustes.laminaGrande &&
        actual.grande === 'no' &&
        (op.captura || e.distancia < actual.inicial.distancia * 0.75)
      )
        void ponerLaminaGrande(actual);
    } else camara.updateProjectionMatrix();
    renderer.render(escena, camara);
    if (depuracion) {
      const i = renderer.info.render;
      const d = Math.round(camara.position.distanceTo(controles.target));
      depuracion.textContent = `llamadas ${i.calls} · triángulos ${i.triangles} · ${Math.round(fps)} fps · a ${d} m`;
    }
  }

  async function ponerLaminaGrande(m: Montada) {
    m.grande = 'pidiendo';
    try {
      const img = await cargarImagen(m.esc.archivos.laminaGrande, carga?.signal);
      if (actual !== m) return img.close();
      const nueva = textura(img);
      const mat = m.terreno.material as Material & { map: Texture };
      mat.map = nueva;
      mat.needsUpdate = true;
      m.lamina.dispose();
      m.lamina = nueva;
      m.grande = 'puesta';
      pedir();
      if (op.captura) requestAnimationFrame(() => requestAnimationFrame(() => (raiz.dataset.listo = '1')));
    } catch {
      m.grande = 'no';
    }
  }

  function textura(img: ImageBitmap): Texture {
    const t = new Texture(img);
    t.flipY = false;
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    t.minFilter = LinearMipmapLinearFilter;
    t.magFilter = LinearFilter;
    t.needsUpdate = true;
    return t;
  }

  /** Encuadre de partida: el dominio esquiable entero, mirando ladera arriba (con el tamaño actual del lienzo). */
  function calcularInicial(m: Pick<Montada, 'esc' | 'datos' | 'pistas' | 'remontes'>): Encuadre {
    const caja = lienzo.getBoundingClientRect();
    if (caja.width > 0 && caja.height > 0) {
      camara.aspect = caja.width / caja.height;
      camara.updateProjectionMatrix();
    }
    const puntos = muestrear([
      ...m.pistas.dibujadas.map((x) => x.puntos),
      ...m.remontes.dibujados.map((x) => x.puntos),
    ]);
    // En pantallas altas (móvil en vertical), más desde arriba: el dominio llena la pantalla
    const inclinacion = camara.aspect < 0.9 ? INCLINACION_ALTA : INCLINACION_INICIAL;
    return encuadreInicial(camara, m.datos.relieve, puntos, m.esc.vista, inclinacion);
  }

  function liberar(m: Montada) {
    m.etiquetas.destruir();
    for (const o of m.objetos) {
      escena.remove(o);
      o.traverse((x) => {
        const malla = x as Mesh;
        malla.geometry?.dispose();
        const mats = Array.isArray(malla.material) ? malla.material : malla.material ? [malla.material] : [];
        for (const mat of mats) {
          (mat as Material & { map?: Texture | null }).map?.dispose();
          mat.dispose();
        }
      });
    }
    m.lamina.dispose();
    m.datos.lamina.close();
  }

  /** Cede el hilo entre pasos pesados: la página sigue respondiendo mientras se monta la escena. */
  const ceder = () => new Promise<void>((r) => setTimeout(r, 0));

  async function montar(id: string) {
    const esc = op.manifiesto.escenas.find((e) => e.id === id) ?? op.manifiesto.escenas[0]!;
    carga?.abort();
    const mia = (carga = new AbortController());
    // La primera vez, el póster con «Cargando»; al cambiar de zona, la anterior sigue a la vista mientras tanto
    if (actual) raiz.setAttribute('aria-busy', 'true');
    else raiz.dataset.estado = 'cargando';
    cerrarFicha();
    let datos: DatosEscena;
    try {
      datos = await cargarEscena(esc, mia.signal);
    } catch (e) {
      // Otra escena pedida mientras tanto: no es un error
      if (mia.signal.aborted) return;
      raiz.removeAttribute('aria-busy');
      throw e;
    }
    const vigente = () => !destruido && carga === mia;
    if (!vigente()) return datos.lamina.close();
    const r = datos.relieve;
    const lamina = textura(datos.lamina);
    const terreno = crearTerreno(r, lamina, op.ajustes.paso);
    const objetos: Object3D[] = [terreno, crearZocalo(r, zocalo(r, esc.cotas.min), op.ajustes.paso)];
    await ceder();
    // Todo se apoya en la malla tal y como se dibuja, también en gama baja
    const suelo = (x: number, y: number) => alturaMalla(r, op.ajustes.paso, x, y);
    const pistas = crearPistas(r, datos.vectores.pistas, anchoLinea, suelo);
    const remontes = crearRemontes(r, datos.vectores.remontes, anchoLinea, suelo);
    await ceder();
    const arboles = crearArboles(r, datos.arboles, op.ajustes.maxArboles, suelo);
    await ceder();
    const edificios = crearEdificios(r, datos.vectores.edificios, suelo);
    objetos.push(arboles, pistas.grupo, remontes.grupo);
    if (edificios) objetos.push(edificios);
    if (!vigente()) return lamina.dispose();
    // Fuera la escena anterior y dentro la nueva, con los sombreadores compilados sin bloquear la página
    if (actual) liberar(actual);
    actual = null;
    escena.add(...objetos);
    const etiquetas = crearEtiquetas(capaEtiquetas, r, datos.vectores, pistas.dibujadas, remontes.dibujados);
    if (difOcultas.size) {
      pistas.filtrar(difOcultas);
      etiquetas.filtrarPistas(difOcultas);
    }
    for (const c of ocultas) aplicarCapa(c, false, { pistas, remontes, etiquetas, objetos });
    const inicial = calcularInicial({ esc, datos, pistas, remontes });
    actual = { esc, datos, objetos, pistas, remontes, etiquetas, lamina, terreno, inicial, grande: 'no' };
    controles.maxDistance = Math.max(r.nx, r.ny) * r.celda * 2.2;
    controles.minDistance = 150;
    colocar(inicial);
    await renderer.compileAsync(escena, camara).catch(() => undefined);
    if (!vigente()) return;
    raiz.dataset.escena = esc.id;
    raiz.dataset.estado = 'listo';
    raiz.dispatchEvent(new CustomEvent('visor:escena', { detail: esc.id }));
    raiz.removeAttribute('aria-busy');
    for (const b of raiz.querySelectorAll<HTMLButtonElement>('[data-escena]'))
      b.setAttribute('aria-pressed', String(b.dataset.escena === esc.id));
    if (op.depuracion) informeDepuracion();
    pedir();
    if (op.captura && !op.ajustes.laminaGrande)
      requestAnimationFrame(() => requestAnimationFrame(() => (raiz.dataset.listo = '1')));
  }

  /** En ?depuracion=1: cuántos puntos de pista quedan por debajo de la malla dibujada. */
  function informeDepuracion() {
    if (!actual) return;
    const r = actual.datos.relieve;
    let total = 0,
      bajo = 0;
    for (const d of actual.pistas.dibujadas)
      for (let i = 0; i < d.puntos.length; i += 3) {
        total++;
        if (d.puntos[i + 2]! < alturaMalla(r, op.ajustes.paso, d.puntos[i]!, d.puntos[i + 1]!) - 0.05) bajo++;
      }
    const pc = total ? (bajo / total) * 100 : 0;
    raiz.dataset.enterradas = pc.toFixed(2);
    console.info(`[visor] ${actual.esc.id}: ${bajo} de ${total} puntos de pista bajo la malla (${pc.toFixed(2)} %)`);
  }

  // ——— Capas y dificultades ———
  const ocultas = new Set<string>();
  const difOcultas = new Set<Dificultad>();
  function aplicarCapa(
    nombre: string,
    visible: boolean,
    m: Pick<Montada, 'pistas' | 'remontes' | 'etiquetas' | 'objetos'>,
  ) {
    const porNombre = (n: string) => m.objetos.find((o) => o.name === n);
    if (nombre === 'pistas') m.pistas.grupo.visible = visible;
    else if (nombre === 'remontes') m.remontes.grupo.visible = visible;
    else if (nombre === 'arboles') {
      const a = porNombre('arboles');
      if (a) a.visible = visible;
      const e = porNombre('edificios');
      if (e) e.visible = visible;
    } else if (nombre === 'nombres') {
      for (const c of ['cumbre', 'pueblo', 'refugio', 'remonte', 'pista'] as ClaseEtiqueta[])
        m.etiquetas.mostrar(c, visible);
    }
  }

  // ——— Selección ———
  let elegido: PistaVector | RemonteVector | null = null;
  function cerrarFicha() {
    if (!actual || !elegido) {
      if (ficha) ficha.hidden = true;
      return;
    }
    actual.pistas.resaltar(null);
    actual.remontes.resaltar(null);
    elegido = null;
    if (ficha) ficha.hidden = true;
    raiz.dispatchEvent(new CustomEvent('visor:seleccion', { detail: null, bubbles: true }));
    pedir();
  }
  function mostrarFicha(t: TextoFicha, color: string | null) {
    if (!ficha) return;
    q<HTMLElement>(ficha, '[data-ficha-tipo]')!.textContent = t.tipo;
    q<HTMLElement>(ficha, '[data-ficha-titulo]')!.textContent = t.titulo;
    const datos = q<HTMLElement>(ficha, '[data-ficha-datos]')!;
    datos.replaceChildren();
    t.datos.forEach((d, i) => {
      const s = document.createElement('span');
      s.textContent = d;
      datos.append(...(i ? [' · ', s] : [s]));
    });
    if (color) ficha.style.setProperty('--c', color);
    else ficha.style.removeProperty('--c');
    ficha.hidden = false;
  }
  function elegirPista(p: PistaVector) {
    if (!actual) return;
    actual.remontes.resaltar(null);
    actual.pistas.resaltar(p);
    elegido = p;
    const g = p.g != null ? actual.datos.vectores.grupos[p.g] : undefined;
    const d = actual.pistas.dibujadas.find((x) => x.pista === p);
    let largo = 0;
    if (d)
      for (let i = 3; i < d.puntos.length; i += 3)
        largo += Math.hypot(d.puntos[i]! - d.puntos[i - 3]!, d.puntos[i + 1]! - d.puntos[i - 2]!);
    mostrarFicha(fichaPista(p, g, largo), `var(--dif-${p.d}-texto, var(--tinta))`);
    raiz.dispatchEvent(
      new CustomEvent('visor:seleccion', { detail: { tipo: 'pista', nombre: p.n, dificultad: p.d }, bubbles: true }),
    );
    pedir();
  }
  function elegirRemonte(r: RemonteVector) {
    if (!actual) return;
    actual.pistas.resaltar(null);
    actual.remontes.resaltar(r);
    elegido = r;
    mostrarFicha(fichaRemonte(r), null);
    raiz.dispatchEvent(new CustomEvent('visor:seleccion', { detail: { tipo: 'remonte', nombre: r.n }, bubbles: true }));
    pedir();
  }

  /** Lo más cercano al punto de la pantalla (en píxeles), si está a menos de 14 px y no lo tapa el relieve. */
  function elegirEn(px: number, py: number) {
    if (!actual) return;
    const caja = lienzo.getBoundingClientRect();
    const v = new Vector3();
    const pantalla = (x: number, y: number, z: number): [number, number] | null => {
      v.set(x, y, z).project(camara);
      if (v.z > 1) return null;
      return [((v.x + 1) / 2) * caja.width, ((1 - v.y) / 2) * caja.height];
    };
    type Candidata = { d: number; x: number; y: number; z: number; que: PistaVector | RemonteVector; pista: boolean };
    let mejor = null as Candidata | null;
    const probar = (puntos: number[], que: PistaVector | RemonteVector, pista: boolean) => {
      let previo: [number, number] | null = null;
      for (let i = 0; i < puntos.length; i += 3) {
        const s = pantalla(puntos[i]!, puntos[i + 1]!, puntos[i + 2]!);
        if (s && previo) {
          const dx = s[0] - previo[0],
            dy = s[1] - previo[1],
            l2 = dx * dx + dy * dy;
          const t = l2 ? Math.min(1, Math.max(0, ((px - previo[0]) * dx + (py - previo[1]) * dy) / l2)) : 0;
          const d = Math.hypot(px - previo[0] - t * dx, py - previo[1] - t * dy);
          // Los remontes ganan por poco: su cable va por encima de las pistas
          const dd = pista ? d : d - 2;
          if (dd < 14 && (!mejor || dd < mejor.d))
            mejor = { d: dd, x: puntos[i]!, y: puntos[i + 1]!, z: puntos[i + 2]!, que, pista };
        }
        previo = s;
      }
    };
    if (actual.pistas.grupo.visible)
      for (const d of actual.pistas.dibujadas) if (actual.pistas.seVe(d.pista)) probar(d.puntos, d.pista, true);
    if (actual.remontes.grupo.visible) for (const d of actual.remontes.dibujados) probar(d.puntos, d.remonte, false);
    const m = mejor as Candidata | null;
    if (m && visibleDesdeCamara(m.x, m.y, m.z)) {
      if (m.pista) elegirPista(m.que as PistaVector);
      else elegirRemonte(m.que as RemonteVector);
    } else cerrarFicha();
  }
  function visibleDesdeCamara(x: number, y: number, z: number): boolean {
    if (!actual) return false;
    const r = actual.datos.relieve,
      o = camara.position;
    const dx = x - o.x,
      dy = y - o.y,
      dz = z - o.z;
    for (let s = 1; s < 48; s++) {
      const t = s / 48;
      if (t > 0.96) break;
      const px = o.x + dx * t,
        py = o.y + dy * t;
      if (dentro(r, px, py) && altura(r, px, py) > o.z + dz * t + 8) return false;
    }
    return true;
  }

  // ——— Eventos ———
  let inicioPuntero: { x: number; y: number } | null = null;
  const alPulsar = (e: PointerEvent) => {
    inicioPuntero = e.isPrimary ? { x: e.clientX, y: e.clientY } : null;
  };
  const alSoltar = (e: PointerEvent) => {
    if (!inicioPuntero || e.button !== 0 || !op.interactivo()) return;
    if (Math.hypot(e.clientX - inicioPuntero.x, e.clientY - inicioPuntero.y) > 5) return;
    const caja = lienzo.getBoundingClientRect();
    elegirEn(e.clientX - caja.left, e.clientY - caja.top);
    inicioPuntero = null;
  };
  renderer.domElement.addEventListener('pointerdown', alPulsar);
  renderer.domElement.addEventListener('pointerup', alSoltar);
  controles.addEventListener('change', () => {
    limitar();
    pedir();
  });

  // La rueda solo acerca con Ctrl (o con el gesto de pellizco) o a pantalla completa: si no, la página se desplaza
  let avisoTiempo = 0;
  const alRueda = (e: WheelEvent) => {
    if (raiz.dataset.pantalla === '1' || e.ctrlKey || e.metaKey) return;
    e.stopPropagation();
    if (aviso) {
      aviso.hidden = false;
      clearTimeout(avisoTiempo);
      avisoTiempo = window.setTimeout(() => (aviso.hidden = true), 1600);
    }
  };
  lienzo.addEventListener('wheel', alRueda, { capture: true });

  // Teclado: flechas (mover), Mayús + flechas (girar e inclinar), + y − (acercar), Inicio (restablecer)
  const alTecla = (e: KeyboardEvent) => {
    if (!actual || e.altKey || e.ctrlKey || e.metaKey) return;
    const en = encuadreDe(camara, controles.target);
    const paso = en.distancia * 0.12;
    const r = (en.rumbo * Math.PI) / 180;
    const delante = new Vector3(Math.sin(r), Math.cos(r), 0),
      derecha = new Vector3(Math.cos(r), -Math.sin(r), 0);
    let hasta: Encuadre;
    const mover = (v: Vector3, k: number) => ({ ...en, objetivo: en.objetivo.clone().addScaledVector(v, k * paso) });
    switch (e.key) {
      case 'ArrowUp':
        hasta = e.shiftKey ? { ...en, inclinacion: Math.min(90, en.inclinacion + 6) } : mover(delante, 1);
        break;
      case 'ArrowDown':
        hasta = e.shiftKey ? { ...en, inclinacion: Math.max(INCLINACION_MIN, en.inclinacion - 6) } : mover(delante, -1);
        break;
      case 'ArrowLeft':
        hasta = e.shiftKey ? { ...en, rumbo: en.rumbo - 12 } : mover(derecha, -1);
        break;
      case 'ArrowRight':
        hasta = e.shiftKey ? { ...en, rumbo: en.rumbo + 12 } : mover(derecha, 1);
        break;
      case '+':
      case '=':
        hasta = { ...en, distancia: Math.max(controles.minDistance, en.distancia * 0.75) };
        break;
      case '-':
      case '_':
        hasta = { ...en, distancia: Math.min(controles.maxDistance, en.distancia / 0.75) };
        break;
      case 'Home':
        actual.inicial = calcularInicial(actual);
        hasta = actual.inicial;
        break;
      case 'Escape':
        if (elegido) {
          cerrarFicha();
          e.preventDefault();
        }
        return;
      default:
        return;
    }
    e.preventDefault();
    ir(hasta, 260);
  };
  lienzo.addEventListener('keydown', alTecla);

  function ir(hasta: Encuadre, dur = 600) {
    if (op.movimientoReducido) {
      colocar(hasta);
      limitar();
      pedir();
      return;
    }
    animacion = { desde: encuadreDe(camara, controles.target), hasta, inicio: performance.now(), dur };
    pedir();
  }

  const observador = new ResizeObserver(() => pedir());
  observador.observe(lienzo);
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    raiz.dataset.estado = 'error';
  });

  const visor: Visor = {
    async cambiarEscena(id) {
      await montar(id);
    },
    restablecer() {
      if (!actual) return;
      actual.inicial = calcularInicial(actual);
      ir(actual.inicial);
    },
    mirarAlNorte() {
      if (!actual) return;
      const e = encuadreDe(camara, controles.target);
      ir({ ...e, rumbo: 0 });
    },
    capa(nombre, visible) {
      if (visible) ocultas.delete(nombre);
      else ocultas.add(nombre);
      if (actual) aplicarCapa(nombre, visible, actual);
      if (!visible && nombre === 'pistas' && elegido && 'd' in elegido) cerrarFicha();
      if (!visible && nombre === 'remontes' && elegido && 't' in elegido) cerrarFicha();
      pedir();
    },
    dificultad(d, visible) {
      if (visible) difOcultas.delete(d);
      else difOcultas.add(d);
      if (actual) {
        actual.pistas.filtrar(difOcultas);
        actual.etiquetas.filtrarPistas(difOcultas);
      }
      if (!visible && elegido && 'd' in elegido && dificultadDe(elegido) === d) cerrarFicha();
      pedir();
    },
    ajustarInteraccion() {
      const si = op.interactivo();
      controles.enabled = si;
      renderer.domElement.style.touchAction = si ? 'none' : 'pan-y';
      pedir();
    },
    seleccionarPorNombre(nombre, tipo, dificultad) {
      if (!actual) return false;
      const buscado = norm(nombre.trim());
      if (tipo === 'pista') {
        const d = actual.pistas.dibujadas.find(
          (x) => norm(x.pista.n.trim()) === buscado && (!dificultad || x.pista.d === dificultad),
        );
        if (d) elegirPista(d.pista);
        return !!d;
      }
      const d = actual.remontes.dibujados.find((x) => norm(x.remonte.n.trim()) === buscado);
      if (d) elegirRemonte(d.remonte);
      return !!d;
    },
    deseleccionar: () => cerrarFicha(),
    redibujar: pedir,
    destruir() {
      destruido = true;
      carga?.abort();
      observador.disconnect();
      controles.dispose();
      if (actual) liberar(actual);
      actual = null;
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
  const elegidaInicial =
    op.escena && op.manifiesto.escenas.some((e) => e.id === op.escena) ? op.escena : op.manifiesto.escenas[0]!.id;
  await montar(elegidaInicial);
  visor.ajustarInteraccion();
  return visor;
}
