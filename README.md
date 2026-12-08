# Estaciones de esquí de España

Mapa interactivo de las estaciones de esquí alpino y nórdico de España: trazado real de pistas y remontes,
horarios, temporada, plano oficial y precios de forfait, alquiler, escuela y otros servicios.

## Abrir la web

Es una web estática sin dependencias de compilación. Basta con abrir `index.html` en el navegador
(funciona también con doble clic, desde `file://`). Para servirla:

```sh
npx serve .        # o cualquier servidor estático
```

Necesita conexión a internet para las teselas del mapa base (Esri, OpenTopoMap) y las fuentes de Google.
Leaflet 1.9.4 está incluido en `vendor/`.

## Estructura

| Ruta | Qué contiene |
|---|---|
| `index.html`, `css/styles.css`, `js/app.js` | La web |
| `data/estaciones.js` / `.json` | Datos de todas las estaciones (generados) |
| `data/pistas/<id>.js` | Trazado de pistas y remontes de cada estación (generado desde OpenStreetMap) |
| `research/grupo-*.json` | Datos recopilados de las webs oficiales, con sus fuentes |
| `research/ajustes.json` | Correcciones manuales que se aplican al generar |
| `research/osm/` | Volcado de OpenStreetMap usado para el trazado |
| `research/ESQUEMA.md` | Esquema de los datos por estación |
| `tools/` | Scripts para regenerar los datos |
| `maqueta/` | Maqueta del buscador de estaciones cercanas (lienzo de diseño interactivo) |

## Regenerar los datos

```sh
node tools/build-estaciones.mjs                                              # research/*.json → data/estaciones.*
node tools/build-pistas.mjs research/osm/osm-pistas-espana.json data/estaciones.json   # OSM → data/pistas/*
node tools/fetch-osm.mjs research/osm/osm-pistas-espana.json                 # (opcional) volver a descargar OSM
```

## Fuentes y licencias

- Precios, horarios y temporadas: webs oficiales de cada estación y fuentes del sector (cada ficha enlaza las suyas).
  Las tarifas cambian: confirma siempre en la web oficial.
- Trazado de pistas y remontes: © colaboradores de OpenStreetMap, licencia ODbL.
- Mapas base: Esri y OpenTopoMap (CC-BY-SA). Los planos oficiales pertenecen a cada estación y se enlazan, no se copian.

## Maqueta del buscador de estaciones cercanas

`maqueta/` contiene una maqueta interactiva de la página. El usuario indica su ubicación (escribiendo una ciudad o unas
coordenadas, o dejando que el navegador la comparta) y ve las estaciones ordenadas por distancia en línea recta, un mapa
y la ficha de cada estación. `maqueta/project/Main.dc.html` se genera con los datos reales de `data/estaciones.json`:

```sh
cd maqueta
node build.mjs ../data/estaciones.json Main.template.html project/Main.dc.html
```
