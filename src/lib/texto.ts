// Normalización de texto para búsquedas sin tildes y para identificadores

/** Minúsculas, sin tildes ni diéresis y sin espacios en los extremos. */
export const norm = (s: unknown): string =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

/** Identificador kebab-case sin tildes: «Boí Taüll» → «boi-taull». */
export const slug = (s: unknown): string =>
  norm(s)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
