// Descarga de OpenStreetMap las pistas, remontes y zonas de esquí de España
// Uso: node tools/fetch-osm.mjs research/osm/osm-pistas-espana.json
import { overpass } from './lib/osm.mjs';

const consulta = `[out:json][timeout:240];
area["ISO3166-1"="ES"]["admin_level"="2"]->.es;
(
  way["piste:type"~"^(downhill|nordic|sled|skitour|snow_park)$"](area.es);
  way["aerialway"~"^(chair_lift|gondola|cable_car|drag_lift|t-bar|j-bar|platter|rope_tow|magic_carpet|mixed_lift)$"](area.es);
  way["landuse"="winter_sports"](area.es);
  relation["landuse"="winter_sports"](area.es);
);
out tags geom qt;`;

await overpass(consulta, process.argv[2], { forzar: true });
