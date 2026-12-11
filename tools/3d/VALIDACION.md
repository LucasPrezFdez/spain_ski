# Validación del lote 3D (fase 5, 10 de diciembre de 2026)

38 estaciones con mapa 3D en 40 escenas (Formigal-Panticosa y Larra-Belagua tienen dos). Las otras 10 no tienen
trazado en OpenStreetMap o es una pista cubierta. La hoja de contactos con todos los pósteres está en
`/sistema/vistas/` (página interna, sin indexar).

## Cómo se ha comprobado

| Comprobación                           | Cómo                                                     | Resultado                                            |
| -------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------- |
| Carga inicial de cada escena ≤ 550 KB  | `npm run presupuestos`                                   | De 147 KB (El Morredero) a 517 KB (Tuixent-la Vansa) |
| Pista bajo el relieve < 1 %            | `?depuracion=1` en las 40 escenas, gama alta y gama baja | 0 % en todas                                         |
| Llamadas de dibujo ≤ 14                | El mismo recorrido                                       | Entre 5 y 14                                         |
| Triángulos                             | El mismo recorrido                                       | Gama alta 0,47–0,98 M; gama baja 0,13–0,46 M         |
| Datos frente a OSM y cifras oficiales  | `npm run 3d:check`                                       | 21 avisos, ninguno de la canalización (abajo)        |
| Costuras del relieve IGN/Terrain Tiles | Detector sobre las 40 rejillas y revisión de las láminas | Ninguna; el IGN cubre también el lado francés        |
| Póster de cada estación                | `npm run 3d:posteres`                                    | 38 de 38                                             |

Recursos en `public/3d/`: 29 MB, más 7 MB de pósteres (22 y 6 MB antes de rehacer el bosque: la lámina grande pesa
más). La fluidez (60 fps en escritorio, 30 en móvil) no se ha medido en equipos reales: las capturas usan WebGL por
software y no sirven para eso.

## Arreglos de este lote

- **Entorno**: de una relación grande (el río Aragón) Overpass solo da los tramos que tocan el recuadro; cerrarlos con
  una recta pintaba 15,5 km² de hielo sobre Candanchú y Astún. Esos anillos se descartan. Tampoco se pintan carreteras
  ni cauces en túnel (el de Somport cruzaba Candanchú en línea recta).
- **Lámina**: los árboles que caían fuera por el borde este se descartan (hacían fallar Aransa y Larra-Belagua). La
  especie del borde del bosque se decide con las máscaras suavizadas.
- **Bosque** (11 de diciembre, tras la revisión del aspecto):
  - cada árbol elige especie al azar según la proporción de hayas del sitio, también los árboles 3D. Donde cambia el
    bosque, las dos especies se mezclan árbol a árbol; en el bosque mixto la proporción varía en rodales de unos
    120 m. Antes, un umbral fijo partía el bosque en manchas de camuflaje de bordes duros;
  - el pinar es más claro, deja ver la nieve entre las copas y lleva algo de nieve en las ramas al sol. La nieve bajo
    los árboles conserva el sombreado de la ladera, con lo que el relieve se lee dentro del bosque;
  - el hayedo es un velo pardo de ramas sobre la nieve, no copas macizas. En 3D, las hayas tienen tronco y copa
    redondeada, de color más claro, y hay un 45 % menos que antes.
- **Visor**: pistas, remontes, árboles y edificios se apoyan en la malla tal como se dibuja. En gama baja la malla va a
  medio detalle y recorta las lomas: antes quedaba bajo el relieve hasta el 13 % de la pista en Baqueira.
- **Encuadre**: la vista inicial no se acerca a menos de 2 km. En las estaciones pequeñas (El Ferial, Santa Inés,
  Aransa) se abría a 600–1000 m, sin cumbres ni pueblo que situaran la estación.

## Avisos de `check.mjs` (21)

Ninguno es un fallo de la canalización: el relieve y nuestras medidas cuadran con la línea dibujada en OSM.

**Cota máxima oficial por encima de cualquier pista o remonte de OSM** (falta trazado o la cifra es la de la cumbre):
Aransa (1951 frente a 2100), Candanchú (2240 / 2400), Espot (2290 / 2500), Port del Comte (2125 / 2400), San Isidro
(2019 / 2100), Sant Joan de l'Erm (2025 / 2150), La Pinilla (cumbre del Pico del Lobo) y Santa Inés (Alto de las Tres
Cruces). En El Morredero no hay remontes en OSM y la cifra oficial queda fuera de la escena.

**Cotas base**: Cerler (la telecabina Benasque–Cerler baja a 1128 m), Larra-Belagua (1000 m en nuestros datos; los
circuitos están entre 1588 y 1734 m) y Tuixent-la Vansa (los circuitos no bajan de 1933 m).

**La Molina** (2271 frente a 2537): los remontes de la Tosa están repartidos a Masella en `data/pistas`.

**Remontes con más del 10 % de diferencia** frente a las etiquetas de OSM: Candanchú, Valdesquí, Lunada, Valdezcaray,
Valgrande-Pajares y Leitariegos. Son etiquetas incoherentes (Brañillín con más desnivel que longitud; Gobia y La Braña
con las mismas cifras copiadas). En los arrastres cortos, 5 m ya son más del 10 %.

**Cumbre**: Las Hoyas (Alto Campoo) tiene 2174 m en OSM y 2099 m en el IGN en ese punto; el nodo parece desplazado.

**Pista sin desnivel**: el Terrain Park de Cerler está dibujado como un anillo cerrado sin `area=yes`.

## Pendiente de decidir

- Datos: la cota base de Larra-Belagua, el reparto de los remontes de la Tosa entre La Molina y Masella, y si los
  remontes de acceso (la telecabina de Benasque) entran en la escena de Cerler, que por ella mide 9,4 km de lado.
