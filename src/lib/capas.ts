// Capas de teselas de los mapas, con su atribución (también en /acerca/).
// Sin Esri: el mapa de España usa el IGN; las estaciones, OpenTopoMap y la ortofoto PNOA del IGN.
export interface Capa {
  nombre: string;
  url: string;
  atribucion: string;
  maxNativo: number;
  subdominios?: string;
}

const wmtsIgn = (servicio: string, capa: string) =>
  `https://www.ign.es/wmts/${servicio}?layer=${capa}&style=default&tilematrixset=GoogleMapsCompatible&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image/jpeg&TileMatrix={z}&TileCol={x}&TileRow={y}`;

const IGN = '<a href="https://www.ign.es">IGN</a> (CC BY 4.0)';
export const OSM = '© colaboradores de <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

export const CAPAS = {
  ignBase: { nombre: 'Mapa', url: wmtsIgn('ign-base', 'IGNBaseTodo'), atribucion: `Mapa base © ${IGN}`, maxNativo: 17 },
  topo: {
    nombre: 'Relieve',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    subdominios: 'abc',
    atribucion: `Relieve © <a href="https://opentopomap.org">OpenTopoMap</a> (CC BY-SA), ${OSM}, SRTM`,
    maxNativo: 17,
  },
  ortofoto: {
    nombre: 'Satélite',
    url: wmtsIgn('pnoa-ma', 'OI.OrthoimageCoverage'),
    atribucion: `Ortofoto PNOA © ${IGN}`,
    maxNativo: 19,
  },
} satisfies Record<string, Capa>;
