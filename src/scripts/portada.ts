// Portada: filtros, orden por distancia, resumen «Cerca de…» y mapa, a partir del listado que ya viene en el HTML.
// Los filtros se recuerdan en el navegador y se reflejan en la dirección (?desde=Zaragoza&abiertas=1) para compartirla.
import ciudades from '../data/ciudades.json';
import { distKm } from '../lib/distancia.ts';
import { estadoDe, type ClaveEstado, type DatosEstado } from '../lib/estado.ts';
import { fmtD, fmtE, fmtKm, fmtKmPistas, parseD } from '../lib/formato.ts';
import {
  FILTROS_INICIALES,
  claveOrdenEstado,
  filtrosAGuardar,
  filtrosDeURL,
  filtrosGuardados,
  ordenPorDefecto,
  ordenar,
  pasaFiltros,
  resumenCerca,
  resumenPortada,
  titularPortada,
  urlDeFiltros,
  type FichaIndice,
  type Filtros,
} from '../lib/portada.ts';
import { resolverDesde, type Ciudad, type Ubicacion } from '../lib/ubicacion.ts';
import type { MapaEspana } from './mapa-espana.ts';
import { guardarUbicacion, leerUbicacion, olvidarUbicacion } from './ubicacion-guardada.ts';

const CLAVE_FILTROS = 'esqui-es:filtros';

const json = <T>(id: string): T => JSON.parse(document.getElementById(id)?.textContent ?? 'null') as T;
const fichas = json<FichaIndice[]>('indice-estaciones');
const datosEstado = json<Record<string, DatosEstado>>('datos-estado');
const hoy = new Date();
const estados = new Map(fichas.map((f) => [f.id, estadoDe(datosEstado[f.id]!, hoy)]));
const claves = new Map<string, ClaveEstado>([...estados].map(([id, e]) => [id, e.clave]));
const ordenEstado = new Map([...estados].map(([id, e]) => [id, claveOrdenEstado(e)]));

const form = document.querySelector<HTMLFormElement>('[data-filtros]')!;
const lista = document.querySelector<HTMLUListElement>('[data-lista]')!;
const recuento = document.querySelector<HTMLElement>('[data-recuento]')!;
const vacio = document.querySelector<HTMLElement>('[data-vacio]')!;
const cerca = document.querySelector<HTMLElement>('[data-cerca]')!;
const mapa = document.querySelector<MapaEspana>('mapa-espana');
const entradaBuscador = document.querySelector<HTMLInputElement>('#ubic-entrada');
const filas = new Map(
  [...lista.children].map((li) => [li.querySelector<HTMLElement>('[data-id]')!.dataset.id!, li as HTMLLIElement]),
);
const control = <T extends Element>(nombre: string) => form.elements.namedItem(nombre) as T | null;

// ---------- Estado inicial: la dirección manda sobre lo guardado ----------
const leerGuardados = (): string | null => {
  try {
    return localStorage.getItem(CLAVE_FILTROS);
  } catch {
    return null;
  }
};
const params = new URLSearchParams(location.search);
let filtros: Filtros = filtrosDeURL(params, filtrosGuardados(leerGuardados()));
const desde = params.get('desde');
const desdeURL = desde ? resolverDesde(desde, ciudades as Ciudad[]) : null;
if (desdeURL) guardarUbicacion(desdeURL);
let ubicacion: Ubicacion | null = desdeURL ?? leerUbicacion();
if (desdeURL && !params.has('orden')) filtros.orden = 'distancia';
if (!ubicacion && filtros.orden === 'distancia') filtros.orden = ordenPorDefecto(false);

function aControles(): void {
  control<HTMLInputElement>('q')!.value = filtros.q;
  const tipo = form.querySelector<HTMLInputElement>(`input[name="tipo"][value="${filtros.tipo}"]`);
  if (tipo) tipo.checked = true;
  control<HTMLInputElement>('abiertas')!.checked = filtros.abiertas;
  control<HTMLInputElement>('cerradas')!.checked = filtros.cerradas;
  const orden = control<HTMLSelectElement>('orden')!;
  orden.querySelector<HTMLOptionElement>('[value="distancia"]')!.disabled = !ubicacion;
  orden.value = filtros.orden;
}

function deControles(): Filtros {
  const datos = new FormData(form);
  return {
    q: String(datos.get('q') ?? ''),
    tipo: (datos.get('tipo') as Filtros['tipo']) ?? 'todas',
    abiertas: datos.has('abiertas'),
    cerradas: datos.has('cerradas'),
    orden: (datos.get('orden') as Filtros['orden']) ?? ordenPorDefecto(!!ubicacion),
  };
}

// ---------- Pintar ----------
function distanciaEnFila(li: HTMLElement, d: number | null): void {
  let etiqueta = li.querySelector<HTMLElement>('.distancia-js');
  if (d == null) return etiqueta?.remove();
  if (!etiqueta) {
    etiqueta = document.createElement('span');
    etiqueta.className = 'distancia-js num';
    li.querySelector('.estado')?.append(etiqueta);
  }
  etiqueta.textContent = `a ${fmtKm(d)}`;
}

const crear = <K extends keyof HTMLElementTagNameMap>(etiqueta: K, clase: string, texto = '') => {
  const el = document.createElement(etiqueta);
  el.className = clase;
  el.textContent = texto;
  return el;
};

function pintarResumen(): void {
  cerca.hidden = !ubicacion;
  if (!ubicacion) return;
  cerca.querySelector('[data-cerca-titulo]')!.textContent =
    ubicacion.origen === 'gps' ? 'Cerca de ti' : `Cerca de ${ubicacion.nombre}`;
  const items = resumenCerca(fichas, claves, ubicacion).map((p) => {
    const li = crear('li', 'punto');
    li.append(crear('p', 'titulo', p.titulo));
    if (!p.elegida) {
      li.append(crear('p', 'ninguna', p.ninguna));
      return li;
    }
    const { f, d } = p.elegida;
    const nombre = crear('p', 'nombre');
    const a = crear('a', '', f.nombre);
    a.href = `/estacion/${f.id}/`;
    nombre.append(a);
    const linea = crear('p', 'linea');
    const insignia = crear('span', 'insignia', estados.get(f.id)!.texto);
    insignia.dataset.clave = claves.get(f.id);
    linea.append(insignia, crear('span', 'num', `a ${fmtKm(d!)}`));
    if (f.precio != null) linea.append(crear('span', 'num', `forfait ${fmtE(f.precio)}`));
    li.append(nombre, linea);
    return li;
  });
  cerca.querySelector('[data-cerca-lista]')!.replaceChildren(...items);
}

// Parte de hoy en la banda: las abiertas (por cercanía si se sabe desde dónde sale) o las próximas en abrir
const parteTitulo = document.querySelector('[data-parte-titulo]');
const parteLista = document.querySelector('[data-parte-lista]');
function pintarParte(conD: { f: FichaIndice; d: number | null }[]): void {
  if (!parteLista || !parteTitulo) return;
  const abiertas = conD.filter((x) => claves.get(x.f.id) === 'abierta');
  const proximas = ordenar(
    conD.filter((x) => claves.get(x.f.id) === 'pronto' && estados.get(x.f.id)!.inicio),
    'estado',
  ).slice(0, 6);
  const lista = abiertas.length ? ordenar(abiertas, ubicacion ? 'distancia' : 'nombre') : proximas;
  parteTitulo.textContent = abiertas.length ? 'Abiertas hoy' : 'Próximas aperturas';
  parteLista.replaceChildren(
    ...lista.map(({ f, d }) => {
      const li = document.createElement('li');
      const a = crear('a', '');
      a.href = `/estacion/${f.id}/`;
      const dato = abiertas.length
        ? d != null
          ? `a ${fmtKm(d)}`
          : f.km != null
            ? `${fmtKmPistas(f.km)} km`
            : ''
        : fmtD(estados.get(f.id)!.inicio, false);
      a.append(
        crear('span', 'p-nombre', f.nombre),
        crear('span', 'p-donde', f.provincia),
        crear('span', 'p-dato num', dato),
        crear('span', 'p-precio num', f.precio != null ? fmtE(f.precio) : ''),
      );
      li.append(a);
      return li;
    }),
  );
}

function aplicar(): void {
  const conD = fichas.map((f) => ({ f, d: ubicacion ? distKm(ubicacion, f) : null, e: ordenEstado.get(f.id) }));
  const visibles = new Set(conD.filter((x) => pasaFiltros(x.f, filtros, claves.get(x.f.id)!)).map((x) => x.f.id));
  const ordenadas = ordenar(conD, filtros.orden);
  for (const { f, d } of ordenadas) {
    const li = filas.get(f.id)!;
    li.hidden = !visibles.has(f.id);
    distanciaEnFila(li, d);
  }
  lista.append(...ordenadas.map((x) => filas.get(x.f.id)!));

  const n = visibles.size;
  recuento.textContent = n === fichas.length ? `${n} estaciones` : `${n} de ${fichas.length} estaciones`;
  vacio.hidden = n > 0;
  lista.toggleAttribute('data-con-distancia', !!ubicacion);
  pintarResumen();
  pintarParte(conD);

  mapa?.actualizar({
    ubicacion,
    marcas: conD.map(({ f, d }) => ({
      id: f.id,
      nombre: f.nombre,
      tipo: f.tipo,
      lat: f.lat,
      lng: f.lng,
      clave: claves.get(f.id)!,
      textoEstado: estados.get(f.id)!.texto,
      visible: visibles.has(f.id),
      d,
      precio: f.precio,
    })),
  });

  // Dirección compartible (la ubicación del GPS no se pone en la dirección) y filtros recordados
  const compartible = ubicacion && ubicacion.origen !== 'gps' ? ubicacion.nombre : null;
  const qs = urlDeFiltros(filtros, compartible, !!ubicacion).toString();
  history.replaceState(history.state, '', qs ? `?${qs}` : location.pathname);
  try {
    localStorage.setItem(CLAVE_FILTROS, filtrosAGuardar(filtros));
  } catch {
    /* almacenamiento bloqueado */
  }
}

// ---------- Arranque ----------
const abiertasHoy = [...claves.values()].filter((c) => c === 'abierta').length;
const nAbiertas = form.querySelector('[data-n-abiertas]');
if (nAbiertas) nAbiertas.textContent = String(abiertasHoy);
// Con la fecha de quien visita: el parte con el que se compiló la página puede haber caducado
const conParte = [...estados.values()].some((e) => e.parte);
const fechaParte = parseD(Object.values(datosEstado).find((d) => d.estado_fecha)?.estado_fecha);
const titular = document.querySelector('[data-titular]');
if (titular) titular.textContent = titularPortada(abiertasHoy, fichas.length, conParte);
const resumen = document.querySelector('[data-resumen]');
if (resumen) resumen.textContent = resumenPortada(fichas.length, fechaParte, conParte);

if (ubicacion && entradaBuscador) {
  entradaBuscador.value = ubicacion.nombre;
  entradaBuscador
    .closest('buscador-ubicacion')
    ?.querySelector<HTMLElement>('[data-limpiar]')
    ?.removeAttribute('hidden');
}
aControles();
aplicar();

// ---------- Eventos ----------
form.addEventListener('submit', (ev) => ev.preventDefault());
form.addEventListener('input', () => {
  filtros = deControles();
  aplicar();
});

document.addEventListener('ubicacion', (ev) => {
  ubicacion = (ev as CustomEvent<Ubicacion>).detail;
  filtros.orden = 'distancia';
  aControles();
  aplicar();
});

cerca.querySelector('[data-olvidar]')?.addEventListener('click', () => {
  olvidarUbicacion();
  ubicacion = null;
  if (filtros.orden === 'distancia') filtros.orden = ordenPorDefecto(false);
  if (entradaBuscador) {
    entradaBuscador.value = '';
    entradaBuscador
      .closest('buscador-ubicacion')
      ?.querySelector<HTMLElement>('[data-limpiar]')
      ?.setAttribute('hidden', '');
  }
  aControles();
  aplicar();
  entradaBuscador?.focus();
});

vacio.querySelector('[data-quitar]')?.addEventListener('click', () => {
  filtros = { ...FILTROS_INICIALES, orden: filtros.orden };
  aControles();
  aplicar();
  control<HTMLInputElement>('q')?.focus();
});

// Al pasar por una fila, su chincheta se destaca en el mapa
const activar = (ev: Event) => {
  const id = (ev.target as HTMLElement).closest<HTMLElement>('[data-id]')?.dataset.id ?? null;
  mapa?.actualizar({ activo: id });
};
lista.addEventListener('mouseover', activar);
lista.addEventListener('focusin', activar);
lista.addEventListener('mouseleave', () => mapa?.actualizar({ activo: null }));
// …y al pasar por una chincheta, su fila se destaca en el listado
mapa?.addEventListener('marca-activa', (ev) => {
  const id = (ev as CustomEvent<string | null>).detail;
  for (const li of lista.querySelectorAll('[data-desde-mapa]')) li.removeAttribute('data-desde-mapa');
  if (id) filas.get(id)?.setAttribute('data-desde-mapa', '');
});
