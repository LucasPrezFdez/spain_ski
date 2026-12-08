# Esquema de datos por estación

Cada archivo `research/grupo-*.json` es un array JSON de objetos con esta forma.
Todo texto legible va en español con tildes correctas. Lo que no se encuentre: `null` + explicación en `notas`. Nunca inventar.

```jsonc
{
  "id": "baqueira-beret",                 // kebab-case, sin tildes
  "nombre": "Baqueira Beret",
  "tipo": "alpina",                        // "alpina" | "nordica"
  "estado": "operativa",                   // "operativa" | "cerrada" | "incierta"
  "estado_nota": "",                       // p.ej. "Cerrada desde 2021 por fin de concesión"
  "comunidad": "Cataluña",
  "provincia": "Lleida",
  "cordillera": "Pirineo",                 // Pirineo | Cordillera Cantábrica | Sistema Central | Sistema Ibérico | Sierra Nevada | Macizo Galaico
  "localidad": "Naut Aran",
  "coordenadas": { "lat": 42.70123, "lng": 0.93456 },   // base principal de la estación (5 decimales)
  "altitud": { "min": 1500, "max": 2610 },              // metros
  "km_esquiables": 170,
  "pistas": { "total": 110, "verdes": 0, "azules": 0, "rojas": 0, "negras": 0, "otras": "itinerarios, freeride…" },
  "remontes": 36,
  "canones_nieve": 600,                    // o null
  "temporada": { "inicio_previsto": "2026-11-28", "fin_previsto": "2027-04-05", "nota": "" },
  "horario": { "remontes": "09:00–16:30", "taquillas": "08:30–16:00", "nota": "" },
  "contacto": { "web": "https://...", "telefono": "+34 ..." },
  "mapa_pistas": {
    "pagina": "https://... (página oficial del plano)",
    "imagen": "https://... (URL directa .jpg/.png/.webp si existe)",
    "pdf": "https://... (URL directa .pdf si existe)"
  },
  "precios": {
    "temporada": "2026-27",                // temporada a la que corresponden los precios encontrados
    "moneda": "EUR",
    "forfait":  [ { "concepto": "Adulto 1 día (temporada alta)", "precio": 72, "nota": "" } ],
    "alquiler": [ { "concepto": "Equipo completo esquí adulto 1 día", "precio": 30, "nota": "proveedor: ..." } ],
    "escuela":  [ { "concepto": "Clase colectiva 2 h", "precio": 45, "nota": "" } ],
    "otros":    [ { "concepto": "Parking día", "precio": 0, "nota": "gratuito" } ]
  },
  "servicios": ["Escuela de esquí", "Alquiler de material", "Snowpark", "Guardería", "Restaurantes", "Innivación artificial"],
  "fuentes": ["https://..."],
  "fecha_consulta": "2026-12-08",
  "confianza": "alta",                     // "alta" | "media" | "baja"
  "notas": ""
}
```
