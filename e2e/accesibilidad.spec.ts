// Accesibilidad (axe) de las páginas en los dos temas, selector de tema y enlace de salto
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const NORMAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const PAGINAS = [
  '/',
  '/sistema/',
  '/estacion/candanchu/',
  '/estacion/navafria/',
  '/estacion/el-morredero/',
  '/zona/pirineo/',
  '/comparar/',
  '/acerca/',
  '/404.html',
];

for (const ruta of PAGINAS) {
  for (const esquema of ['light', 'dark'] as const) {
    test(`${ruta} no tiene errores de accesibilidad (${esquema})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: esquema, reducedMotion: 'reduce' });
      await page.goto(ruta);
      const r = await new AxeBuilder({ page }).withTags(NORMAS).analyze();
      const errores = r.violations.map(
        (v) => `${v.id} (${v.nodes.length}): ${v.help}\n  ${v.nodes.map((n) => n.target.join(' ')).join('\n  ')}`,
      );
      expect(errores, errores.join('\n')).toEqual([]);
    });
  }
}

test('el selector de tema aplica el tema elegido y lo recuerda', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/sistema/');
  const raiz = page.locator('html');
  await expect(raiz).not.toHaveAttribute('data-tema');

  await page.getByRole('radio', { name: 'Tema oscuro' }).check();
  await expect(raiz).toHaveAttribute('data-tema', 'oscuro');
  const fondo = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(await fondo()).toBe('rgb(11, 18, 32)');

  await page.reload();
  await expect(raiz).toHaveAttribute('data-tema', 'oscuro');
  await expect(page.getByRole('radio', { name: 'Tema oscuro' })).toBeChecked();

  await page.getByRole('radio', { name: 'Tema del sistema' }).check();
  await expect(raiz).not.toHaveAttribute('data-tema');
  expect(await fondo()).toBe('rgb(255, 255, 255)');
});

test('el enlace «Saltar al contenido» es el primer elemento enfocable', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium');
  await page.goto('/sistema/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Saltar al contenido' })).toBeFocused();
});

test('la portada no tiene errores de accesibilidad con el mapa cargado', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?desde=Zaragoza');
  const mapa = page.locator('mapa-espana');
  await mapa.scrollIntoViewIfNeeded();
  await expect(mapa).toHaveAttribute('data-estado', 'listo');
  // La vista «cerca» encuadra las tres más cercanas a Zaragoza; Candanchú es una de ellas
  // (Astún está a 3 km y su cuadro tapa el de Candanchú: el clic se envía al marcador directamente)
  await mapa.locator('.leaflet-marker-icon', { hasText: 'Candanchú' }).dispatchEvent('click');
  await expect(page.locator('.popup-estacion')).toBeVisible();
  const r = await new AxeBuilder({ page }).withTags(NORMAS).analyze();
  const errores = r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  expect(errores, errores.join('\n')).toEqual([]);
});
