// Esquema de una estación tal como la genera tools/build-estaciones.mjs (data/estaciones.json).
// Astro lo usa para validar los datos al compilar; los tipos se derivan de aquí.
import { z } from 'astro/zod';

const texto = z.string();
const textoONulo = z.string().nullable();
const numeroONulo = z.number().nullable();

const lineaPrecio = z.object({
  concepto: texto,
  precio: numeroONulo,
  nota: texto,
});

export const esquemaEstacion = z.object({
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  nombre: texto,
  tipo: z.enum(['alpina', 'nordica', 'indoor']),
  estado: z.enum(['operativa', 'cerrada', 'incierta']),
  estado_nota: texto,
  comunidad: texto,
  provincia: texto,
  cordillera: texto,
  localidad: texto,
  coordenadas: z.object({ lat: z.number().min(27).max(44.5), lng: z.number().min(-19).max(5) }),
  altitud: z.object({ min: numeroONulo, max: numeroONulo }),
  km_esquiables: numeroONulo,
  pistas: z.object({
    total: numeroONulo,
    verdes: numeroONulo,
    azules: numeroONulo,
    rojas: numeroONulo,
    negras: numeroONulo,
    otras: texto,
  }),
  remontes: numeroONulo,
  canones_nieve: numeroONulo,
  temporada: z.object({ inicio_previsto: textoONulo, fin_previsto: textoONulo, nota: texto }),
  horario: z.object({ remontes: textoONulo, taquillas: textoONulo, nota: texto }),
  contacto: z.object({ web: textoONulo, telefono: textoONulo }),
  mapa_pistas: z.object({
    pagina: textoONulo,
    imagen: textoONulo,
    pdf: textoONulo,
    imagen_kb: z.number().optional(),
    pdf_kb: z.number().optional(),
  }),
  precios: z.object({
    temporada: textoONulo,
    moneda: z.literal('EUR'),
    forfait: z.array(lineaPrecio),
    alquiler: z.array(lineaPrecio),
    escuela: z.array(lineaPrecio),
    otros: z.array(lineaPrecio),
  }),
  servicios: z.array(texto),
  fuentes: z.array(texto),
  fecha_consulta: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  confianza: z.enum(['alta', 'media', 'baja']),
  notas: texto,
  /**
   * Último parte publicado (lo fija research/ajustes.json): abierta, pendiente (aún no ha abierto) o cerrada (abrió,
   * pero ese día está cerrada, p. ej. tras una lluvia)
   */
  estado_hoy: z.enum(['abierta', 'pendiente', 'cerrada']).optional(),
  /** Fecha de ese parte */
  estado_fecha: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  /** Textos para la web, reescritos a partir de las notas de investigación (research/textos.json) */
  textos: z.object({ estado: textoONulo, temporada: textoONulo, horario: textoONulo, otras: textoONulo }).optional(),
  /** Forfait de adulto de un día usado para comparar estaciones */
  forfait_ref: z.object({ precio: z.number(), concepto: texto }).nullable(),
});

export type Estacion = z.infer<typeof esquemaEstacion>;
export type LineaPrecio = z.infer<typeof lineaPrecio>;
