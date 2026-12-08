// Comprueba en dist/ que no haya palabras pegadas («13de esquí», «navegador.Más»). Pasaba con compressHTML de
// Astro, que quitaba saltos de línea entre una expresión o un enlace y el texto siguiente. Uso, tras compilar:
// node tools/comprobar-espacios.mjs
import fs from 'node:fs';
import path from 'node:path';

const PATRONES = [
  // Número pegado a una palabra («13de»)
  /\d[a-záéíóúñ]{2,}/,
  // Punto, coma o dos puntos pegados a la palabra siguiente («navegador.Más»)
  /[a-záéíóúñ)][.,;:][A-ZÁÉÍÓÚÑa-záéíóúñ]{2,}/,
];
// Direcciones web, rutas, variables CSS y similares: no son texto corrido
const noEsTexto = (palabra) =>
  /[/%@]|^--|^[\w.-]+\.[a-z]{2,4}\.?$|^\d+(?:[.,]\d+)?(?:px|rem|em|ms|xl|xs)\b/.test(palabra);

const raiz = path.resolve('dist');
const paginas = [];
const recorrer = (d) => {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) recorrer(p);
    else if (f.name.endsWith('.html')) paginas.push(p);
  }
};
recorrer(raiz);

// Texto como se ve: los espacios del HTML cuentan como uno, los elementos en línea se funden y los de bloque separan
const EN_LINEA = /^(a|b|strong|em|i|span|abbr|time|sup|sub|code)$/i;
let fallos = 0;
for (const f of paginas) {
  const texto = fs
    .readFileSync(f, 'utf8')
    .replace(/<(script|style|svg|template)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/<\/?([a-z0-9-]+)[^>]*>/gi, (_, t) => (EN_LINEA.test(t) ? '' : '\n'))
    .replace(/&nbsp;|&#160;/g, ' ');
  for (const linea of texto.split('\n')) {
    for (const palabra of linea.trim().split(' ')) {
      if (PATRONES.some((re) => re.test(palabra)) && !noEsTexto(palabra)) {
        fallos++;
        console.log(`${path.relative(raiz, f)}: «${palabra}» en «${linea.trim().slice(0, 80)}»`);
      }
    }
  }
}
if (fallos) {
  console.error(`${fallos} palabras pegadas`);
  process.exit(1);
}
console.log(`Sin palabras pegadas en ${paginas.length} páginas`);
