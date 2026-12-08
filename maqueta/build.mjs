// Genera project/Main.dc.html a partir de la plantilla, los datos reales y el contorno del mapa.
import fs from 'fs';
import path from 'path';

const [, , datosPath, plantillaPath, salidaPath] = process.argv;
const est = JSON.parse(fs.readFileSync(datosPath, 'utf8'));

const r1 = n => (n == null ? null : Math.round(n * 100000) / 100000);
const primero = arr => (Array.isArray(arr) && arr.length ? { c: arr[0].concepto, p: arr[0].precio, nota: arr[0].nota || '' } : null);
const D = est.map(e => ({
  id: e.id,
  n: e.nombre,
  t: e.tipo,
  st: e.estado,
  hoy: e.estado_hoy || null,
  nota: e.estado_nota || '',
  loc: e.localidad || '',
  prov: e.provincia || '',
  com: e.comunidad || '',
  cord: e.cordillera || '',
  lat: r1(e.coordenadas?.lat),
  lng: r1(e.coordenadas?.lng),
  amin: e.altitud?.min ?? null,
  amax: e.altitud?.max ?? null,
  km: e.km_esquiables ?? null,
  pt: e.pistas ? [e.pistas.verdes || 0, e.pistas.azules || 0, e.pistas.rojas || 0, e.pistas.negras || 0, e.pistas.total ?? null] : null,
  rem: e.remontes ?? null,
  can: e.canones_nieve ?? null,
  ini: e.temporada?.inicio_previsto || null,
  fin: e.temporada?.fin_previsto || null,
  hr: e.horario?.remontes || null,
  tq: e.horario?.taquillas || null,
  web: e.contacto?.web || null,
  tel: e.contacto?.telefono || null,
  plano: e.mapa_pistas?.pagina || e.mapa_pistas?.pdf || e.mapa_pistas?.imagen || null,
  fp: e.forfait_ref?.precio ?? null,
  fc: e.forfait_ref?.concepto || null,
  alq: primero(e.precios?.alquiler),
  esc: primero(e.precios?.escuela),
  serv: (e.servicios || []).slice(0, 8),
  ptemp: e.precios?.temporada || null,
}));

// Capitales de provincia peninsulares y otras ciudades, para la ubicación manual
const C = [
  ['Madrid', 'Comunidad de Madrid', 40.4168, -3.7038], ['Barcelona', 'Cataluña', 41.3874, 2.1686],
  ['Valencia', 'Comunidad Valenciana', 39.4699, -0.3763], ['Sevilla', 'Andalucía', 37.3891, -5.9845],
  ['Zaragoza', 'Aragón', 41.6488, -0.8891], ['Málaga', 'Andalucía', 36.7213, -4.4214],
  ['Murcia', 'Región de Murcia', 37.9922, -1.1307], ['Bilbao', 'País Vasco', 43.263, -2.935],
  ['Alicante', 'Comunidad Valenciana', 38.3452, -0.481], ['Córdoba', 'Andalucía', 37.8882, -4.7794],
  ['Valladolid', 'Castilla y León', 41.6523, -4.7245], ['Vigo', 'Galicia', 42.2406, -8.7207],
  ['Gijón', 'Asturias', 43.5322, -5.6611], ['A Coruña', 'Galicia', 43.3623, -8.4115],
  ['Vitoria-Gasteiz', 'País Vasco', 42.8467, -2.6716], ['Granada', 'Andalucía', 37.1773, -3.5986],
  ['Oviedo', 'Asturias', 43.3614, -5.8593], ['Pamplona', 'Navarra', 42.8125, -1.6458],
  ['Almería', 'Andalucía', 36.834, -2.4637], ['San Sebastián', 'País Vasco', 43.3183, -1.9812],
  ['Santander', 'Cantabria', 43.4623, -3.81], ['Burgos', 'Castilla y León', 42.3439, -3.6969],
  ['Albacete', 'Castilla-La Mancha', 38.9943, -1.8585], ['Castellón de la Plana', 'Comunidad Valenciana', 39.9864, -0.0513],
  ['Logroño', 'La Rioja', 42.4627, -2.445], ['Badajoz', 'Extremadura', 38.8794, -6.9707],
  ['Salamanca', 'Castilla y León', 40.9701, -5.6635], ['Huelva', 'Andalucía', 37.2614, -6.9447],
  ['Lleida', 'Cataluña', 41.6176, 0.62], ['Tarragona', 'Cataluña', 41.1189, 1.2445],
  ['León', 'Castilla y León', 42.5987, -5.5671], ['Cádiz', 'Andalucía', 36.5271, -6.2886],
  ['Jaén', 'Andalucía', 37.7796, -3.7849], ['Ourense', 'Galicia', 42.3358, -7.8639],
  ['Girona', 'Cataluña', 41.9794, 2.8214], ['Lugo', 'Galicia', 43.0097, -7.5568],
  ['Cáceres', 'Extremadura', 39.4753, -6.3724], ['Santiago de Compostela', 'Galicia', 42.8782, -8.5448],
  ['Guadalajara', 'Castilla-La Mancha', 40.633, -3.1669], ['Toledo', 'Castilla-La Mancha', 39.8628, -4.0273],
  ['Pontevedra', 'Galicia', 42.431, -8.6444], ['Palencia', 'Castilla y León', 42.0095, -4.5288],
  ['Ciudad Real', 'Castilla-La Mancha', 38.9848, -3.9274], ['Zamora', 'Castilla y León', 41.5034, -5.7467],
  ['Ávila', 'Castilla y León', 40.6565, -4.6818], ['Cuenca', 'Castilla-La Mancha', 40.0704, -2.1374],
  ['Huesca', 'Aragón', 42.1401, -0.4089], ['Segovia', 'Castilla y León', 40.9429, -4.1088],
  ['Soria', 'Castilla y León', 41.7666, -2.479], ['Teruel', 'Aragón', 40.3456, -1.1065],
  ['Jerez de la Frontera', 'Andalucía', 36.685, -6.1261], ['Cartagena', 'Región de Murcia', 37.6257, -0.9966],
  ['Elche', 'Comunidad Valenciana', 38.2699, -0.6983], ['Marbella', 'Andalucía', 36.5101, -4.8825],
  ['Algeciras', 'Andalucía', 36.1408, -5.4562], ['Ponferrada', 'Castilla y León', 42.5466, -6.5962],
  ['Manresa', 'Cataluña', 41.7251, 1.8266], ['Jaca', 'Aragón', 42.5694, -0.549],
  ['Puigcerdà', 'Cataluña', 42.4318, 1.9282], ['Mérida', 'Extremadura', 38.9161, -6.3437],
  ['Talavera de la Reina', 'Castilla-La Mancha', 39.9635, -4.8308], ['Benidorm', 'Comunidad Valenciana', 38.5411, -0.1225],
].map(([n, p, lat, lng]) => ({ n, p, lat, lng }));

// Contornos aproximados (lng, lat)
const BORDE_PT = [[-7.4, 37.17], [-7.45, 37.52], [-7.25, 37.9], [-7.05, 38.05], [-7.3, 38.45], [-7.15, 38.75], [-6.98, 38.88], [-7.05, 39.05], [-7.3, 39.4], [-7.53, 39.66], [-7.0, 39.67], [-6.9, 40.0], [-6.86, 40.27], [-6.8, 40.55], [-6.9, 40.85], [-6.93, 41.03], [-6.6, 41.25], [-6.27, 41.5], [-6.2, 41.6], [-6.55, 41.68], [-6.6, 41.95], [-7.2, 41.88], [-7.6, 41.85], [-8.1, 41.82], [-8.26, 42.11], [-8.64, 42.03], [-8.87, 41.87]];
const PIRINEO = [[-1.78, 43.37], [-1.6, 43.25], [-1.4, 43.05], [-1.0, 43.0], [-0.75, 42.95], [-0.3, 42.82], [0.0, 42.7], [0.4, 42.7], [0.7, 42.86], [0.95, 42.8], [1.15, 42.72], [1.42, 42.62], [1.45, 42.44], [1.72, 42.49], [1.97, 42.45], [2.2, 42.42], [2.5, 42.35], [2.85, 42.45], [3.16, 42.43]];
const NORTE = [[-8.87, 41.87], [-8.88, 42.12], [-8.72, 42.25], [-8.85, 42.45], [-9.05, 42.58], [-9.0, 42.78], [-9.28, 42.88], [-9.2, 43.15], [-8.81, 43.32], [-8.42, 43.38], [-8.25, 43.48], [-7.87, 43.77], [-7.69, 43.79], [-7.3, 43.6], [-7.04, 43.55], [-6.5, 43.56], [-5.85, 43.66], [-5.66, 43.56], [-5.2, 43.48], [-4.5, 43.4], [-3.8, 43.48], [-3.4, 43.42], [-2.93, 43.43], [-2.5, 43.38], [-1.98, 43.32]];
const MEDIT = [[3.32, 42.32], [3.17, 42.26], [3.12, 42.05], [3.2, 41.95], [2.8, 41.65], [2.17, 41.37], [1.7, 41.2], [1.25, 41.1], [0.95, 40.95], [0.87, 40.72], [0.5, 40.45], [0.2, 40.15], [-0.03, 39.98], [-0.2, 39.7], [-0.32, 39.47], [-0.25, 39.2], [-0.1, 38.95], [0.23, 38.73], [-0.13, 38.53], [-0.48, 38.34], [-0.6, 38.15], [-0.68, 37.98], [-0.75, 37.75], [-0.69, 37.63], [-0.98, 37.58], [-1.25, 37.56], [-1.58, 37.4], [-1.9, 37.0], [-2.19, 36.72], [-2.47, 36.83], [-2.8, 36.72], [-3.3, 36.74], [-3.52, 36.72], [-4.0, 36.74], [-4.42, 36.72], [-4.88, 36.5], [-5.15, 36.42], [-5.35, 36.15], [-5.6, 36.01], [-6.04, 36.18], [-6.3, 36.53], [-6.43, 36.75], [-6.35, 36.78], [-6.55, 36.95], [-6.95, 37.2], [-7.25, 37.2]];
const ESPANA = [...NORTE, ...PIRINEO, ...MEDIT, ...BORDE_PT];
const COSTA_PT = [[-8.87, 41.87], [-8.8, 41.6], [-8.67, 41.15], [-8.75, 40.64], [-8.87, 40.15], [-9.07, 39.6], [-9.38, 39.36], [-9.5, 38.78], [-9.15, 38.69], [-9.21, 38.41], [-8.9, 38.48], [-8.87, 37.95], [-8.8, 37.6], [-8.99, 37.02], [-8.67, 37.1], [-7.93, 37.0]];
const PORTUGAL = [...COSTA_PT, ...BORDE_PT];
const FRANCIA = [[-1.78, 43.37], [-1.5, 43.55], [-1.4, 44.0], [-1.3, 44.8], [3.8, 44.8], [3.8, 43.5], [3.3, 43.27], [3.05, 42.95], [3.05, 42.55], ...PIRINEO.slice().reverse()];
const MALLORCA = [[2.35, 39.55], [2.95, 39.95], [3.2, 39.9], [3.48, 39.72], [3.25, 39.37], [3.05, 39.27], [2.75, 39.45], [2.55, 39.45]];
const IBIZA = [[1.2, 38.97], [1.45, 39.1], [1.6, 39.05], [1.55, 38.88], [1.38, 38.85]];

const PX = lng => (lng + 9.5) * 76.92;
const PY = lat => (43.95 - lat) * 100.42;
const ruta = pts => 'M' + pts.map(([lng, lat]) => PX(lng).toFixed(1) + ' ' + PY(lat).toFixed(1)).join('L') + 'Z';

let html = fs.readFileSync(plantillaPath, 'utf8');
const sust = {
  __DATA__: JSON.stringify(D),
  __CIUDADES__: JSON.stringify(C),
  __ESPANA__: ruta(ESPANA),
  __PORTUGAL__: ruta(PORTUGAL),
  __FRANCIA__: ruta(FRANCIA),
  __ISLAS__: ruta(MALLORCA) + ruta(IBIZA),
};
for (const [k, v] of Object.entries(sust)) {
  if (!html.includes(k)) throw new Error('Falta ' + k + ' en la plantilla');
  html = html.split(k).join(v);
}
if (/<\/script/i.test(JSON.stringify(D))) throw new Error('Los datos contienen </script');
fs.mkdirSync(path.dirname(salidaPath), { recursive: true });
fs.writeFileSync(salidaPath, html);
console.log('OK', salidaPath, html.length, 'caracteres; datos', sust.__DATA__.length);
console.log('madrid-snowzone nota:', est.find(e => e.id === 'madrid-snowzone')?.estado_nota);
