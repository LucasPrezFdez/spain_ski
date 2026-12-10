# Estaciones de esquí de España

Las 48 estaciones de esquí alpino y nórdico de España: cuáles abren hoy, el forfait, temporada y horarios, el trazado
de pistas y remontes con su desnivel y su pendiente, y un mapa 3D de cada estación hecho a partir del relieve del IGN
y de OpenStreetMap.

Web estática con [Astro](https://astro.build), sin framework de interfaz: lo interactivo son custom elements que se
cargan cuando hacen falta. El mapa 3D usa [three.js](https://threejs.org). Se publica en Cloudflare Pages.

## Puesta en marcha

Necesita Node 24 (`.node-version`).

```sh
npm install
npm run dev           # servidor de desarrollo en http://localhost:4321
npm run build         # web estática en dist/
npm run preview       # sirve dist/ (Astro solo admite una vista previa a la vez: npx astro preview stop)
npm run verifica      # todo lo que comprueba la CI: lint, formato, tipos, pruebas, compilación,
                      # palabras pegadas, presupuestos de peso y pruebas de extremo a extremo
```

## Estructura

| Ruta | Qué contiene |
|---|---|
| `src/pages/` | Portada, `/estacion/<id>/` (48), `/zona/<cordillera>/` (6), `/comparar/`, `/acerca/`, 404 y `/sistema/` (sistema de diseño, fuera del mapa del sitio) |
| `src/components/` | Componentes Astro: `ui/` (sistema de diseño), `estacion/`, `portada/`, `sitio/` |
| `src/lib/` | Lógica pura y probada: formato, estado del día, precios, distancias, ubicación, dificultades, temporada, tiempo |
| `src/scripts/` | Custom elements del navegador: mapas (Leaflet), buscador de ubicación, tabla ordenable, tema, plano oficial |
| `src/3d/` | Visor 3D: `arranque.ts` (`<visor-3d>`, sin three.js) y `visor.ts` con el resto, que se pide con `import()` |
| `src/styles/` | Tokens (`tokens.css`), base y componentes |
| `src/content.config.ts` | Carga `data/estaciones.json` y la valida con el esquema de `src/lib/esquema.ts` al compilar |
| `data/` | Datos generados: `estaciones.json`, `pistas/<id>.json`, `analitica/<id>.json`, `escenas.json` |
| `research/` | Datos recopilados a mano con sus fuentes (`grupo-*.json`), ajustes, textos y entorno de OpenStreetMap |
| `public/3d/` | Recursos del visor 3D (generados) y pósteres |
| `tools/` | Generación de datos, mapa 3D, pósteres, imagen para redes y comprobaciones |
| `tests/`, `e2e/` | Pruebas con Vitest y con Playwright |

## Datos

```sh
npm run datos                                      # research/*.json y OSM → data/estaciones.json y data/pistas/
node tools/fetch-osm.mjs research/osm/osm-pistas-espana.json   # (opcional) volver a descargar las pistas de OSM
```

- `research/ajustes.json`: correcciones manuales que se aplican al generar, incluida la fecha del parte (`_parte.fecha`).
- `research/textos.json` y `research/notas-precios.json`: los textos que se muestran en las fichas.
- `research/ESQUEMA.md`: el esquema de una estación.

La CI regenera `data/` y falla si cambia algo: los datos generados tienen que estar al día en el repositorio.

## Mapa 3D

Cada estación con trazado tiene una o varias escenas (`data/escenas.json`; Formigal-Panticosa tiene dos). Los pasos
están en `tools/3d/`:

```sh
npm run 3d:escenas                    # agrupa pistas y remontes en escenas → data/escenas.json
npm run 3d -- baqueira-beret          # relieve → entorno → analítica → lámina → salida → comprobaciones
npm run 3d -- todas
npm run build && npm run 3d:posteres  # pósteres (captura del propio visor) → public/3d/posteres/
```

- **Relieve**: MDT05 del IGN (WCS) y, fuera de España, Terrain Tiles. Las descargas quedan en `research/dem/`
  (unos 700 MB, fuera de git). Las peticiones al WCS van alineadas al origen de la cobertura, con `SCALESIZE` e
  interpolación bilineal: si no, el servidor quita o repite columnas y salen rayas en el sombreado.
- **Entorno**: una consulta a Overpass por escena; el resultado recortado va en `research/osm/entorno/` (en git, para
  repintar sin red).
- **Lámina**: la textura pintada (nieve sombreada, roca, bosque, agua, carreteras, edificios), en dos tamaños.
- **Analítica**: desnivel y pendiente de cada pista y remonte; alimenta también la ficha aunque no haya 3D.
- **Salida**: `public/3d/<estación>.json` (manifiesto) y `public/3d/<estación>/` con relieve (Uint16 en decímetros
  con zlib), láminas WebP, vectores y árboles, con hash en el nombre (caché inmutable, `public/_headers`).
- **Comprobaciones** (`npm run 3d:check`): cumbres, cotas y longitudes de los remontes frente a OSM, holgura de los
  cables y pistas cuesta abajo.
- **Pósteres**: Chromium con SwiftShader, así que salen iguales en cualquier equipo y Cloudflare no necesita GPU.
- **Revisión**: la hoja de contactos con todos los pósteres está en `/sistema/vistas/` (interna, sin indexar) y el
  último informe de validación, en `tools/3d/VALIDACION.md`.

En el navegador, `?depuracion=1` muestra llamadas de dibujo, triángulos y fotogramas, y mide cuántos puntos de pista
quedan bajo la malla; `?gama=baja` fuerza la gama baja; `?captura=1` es el modo de los pósteres.

## Presupuestos

`npm run presupuestos` (en la CI, tras compilar) falla si se pasa alguno:

- JavaScript inicial: 15 KB comprimido en la portada y 10 KB en las fichas;
- visor 3D (three.js): 180 KB comprimido, y nunca en la carga inicial;
- cada escena 3D: 550 KB de carga inicial (la lámina grande se pide al acercarse).

## Publicación

Cloudflare Pages con la integración de GitHub (proyecto `estaciones-esqui`): compila `npm run build` y publica
`dist/`. Cada rama tiene su vista previa (`rediseno` → https://rediseno.estaciones-esqui.pages.dev) y `main` es la
producción.

## Fuentes y licencias

- Precios, horarios y temporadas: webs oficiales de cada estación; cada ficha enlaza las páginas consultadas.
  Las tarifas cambian: confirma siempre en la web oficial.
- Pistas, remontes, bosques y edificios: © colaboradores de OpenStreetMap, licencia ODbL.
- Relieve y mapa base de España: © Instituto Geográfico Nacional, CC BY 4.0. Fuera de España, Terrain Tiles.
- Mapa de relieve: OpenTopoMap (CC BY-SA). Previsión del tiempo: Open-Meteo (CC BY 4.0).
- Los planos oficiales pertenecen a cada estación y se enlazan, no se copian.
