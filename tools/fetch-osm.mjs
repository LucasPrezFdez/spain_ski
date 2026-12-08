import fs from 'node:fs';
const q = `[out:json][timeout:240];
area["ISO3166-1"="ES"]["admin_level"="2"]->.es;
(
  way["piste:type"~"^(downhill|nordic|sled|skitour|snow_park)$"](area.es);
  way["aerialway"~"^(chair_lift|gondola|cable_car|drag_lift|t-bar|j-bar|platter|rope_tow|magic_carpet|mixed_lift)$"](area.es);
  way["landuse"="winter_sports"](area.es);
  relation["landuse"="winter_sports"](area.es);
);
out tags geom qt;`;
const urls = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let wait = 5000;
outer: for (let attempt = 0; attempt < 4; attempt++) {
  for (const u of urls) {
    try {
      const r = await fetch(u, {
        method: 'POST',
        body: 'data=' + encodeURIComponent(q),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'spain-ski-map/0.1' },
      });
      const t = await r.text();
      let ok = false;
      try {
        const j = JSON.parse(t);
        ok = Array.isArray(j.elements) && j.elements.length > 0;
      } catch {
        /* respuesta no JSON: el servidor está saturado, se prueba el siguiente */
      }
      console.log(attempt, u, r.status, t.length, ok);
      if (ok) {
        fs.writeFileSync(process.argv[2], t);
        break outer;
      }
    } catch (e) {
      console.log(u, 'ERR', e.message);
    }
  }
  await sleep(wait);
  wait *= 2;
}
