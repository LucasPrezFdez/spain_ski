// Visor 3D: carga al acercarse, selección de pistas y remontes en los dos sentidos, teclado, zonas, móvil y reserva
// sin WebGL. Chromium dibuja con SwiftShader (playwright.config.ts), así que no hace falta GPU.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

const visor = (page: Page) => page.locator('visor-3d');

async function cargar(page: Page, ruta: string) {
  await page.goto(ruta);
  await visor(page).scrollIntoViewIfNeeded();
  await expect(visor(page)).toHaveAttribute('data-estado', 'listo', { timeout: 60_000 });
}

test.describe('escritorio', () => {
  test.skip(({ isMobile }) => isMobile, 'Con ratón');

  test('carga al acercarse y dibuja la estación con sus nombres', async ({ page }) => {
    await page.goto('/estacion/sierra-nevada/');
    // Antes de cargar: el póster, que es una captura del propio visor
    await expect(visor(page).locator('.v3-poster')).toHaveAttribute('src', /\/3d\/posteres\/sierra-nevada-800\./);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /sierra-nevada-og\.\w+\.jpg$/);
    await cargar(page, '/estacion/sierra-nevada/');
    await expect(visor(page).locator('canvas')).toBeVisible();
    await expect(visor(page).locator('.v3-poster')).toBeHidden();
    await expect(visor(page).locator('.et-cumbre', { hasText: 'Pico del Veleta' })).toBeVisible();
    await expect(visor(page).locator('.v3-atribucion')).toContainText('MDT05 © IGN');
    await expect(visor(page).locator('[data-escala]')).toHaveText(/^\d+(,\d)? k?m$/);
  });

  test('pulsar una pista abre su ficha y la marca en la lista', async ({ page }) => {
    await cargar(page, '/estacion/sierra-nevada/');
    const etiqueta = visor(page).locator('.et-pista', { hasText: 'Loma Dílar' });
    const caja = (await etiqueta.boundingBox())!;
    await page.mouse.click(caja.x + caja.width / 2, caja.y + caja.height / 2);
    const ficha = visor(page).locator('[data-ficha]');
    await expect(ficha).toBeVisible();
    await expect(ficha).toContainText('Pista azul');
    await expect(ficha).toContainText('Loma Dílar');
    await expect(ficha).toContainText(/\d+ m de desnivel/);
    await expect(page.locator('#pistas .elegida')).toContainText('Loma Dílar');
    // Escape la cierra
    await visor(page).locator('[data-lienzo]').focus();
    await page.keyboard.press('Escape');
    await expect(ficha).toBeHidden();
    await expect(page.locator('#pistas .elegida')).toHaveCount(0);
  });

  test('desde la lista se elige la pista en el visor', async ({ page }) => {
    await page.goto('/estacion/sierra-nevada/');
    const rojas = page.locator('#pistas details').filter({ hasText: 'Rojas' });
    await rojas.locator('summary').click();
    await rojas.getByRole('button', { name: 'Universiada', exact: true }).click();
    await expect(visor(page)).toHaveAttribute('data-estado', 'listo', { timeout: 60_000 });
    await expect(visor(page).locator('[data-ficha]')).toContainText('Universiada');
    await expect(visor(page).locator('[data-ficha]')).toContainText('Pista roja');
  });

  test('una pista de la otra zona cambia de escena', async ({ page }) => {
    await cargar(page, '/estacion/formigal-panticosa/');
    await expect(visor(page)).toHaveAttribute('data-escena', 'formigal');
    const remontes = page.locator('#pistas details').filter({ hasText: 'Remontes' });
    await remontes.locator('summary').click();
    await remontes.getByRole('button', { name: 'Petrosos', exact: true }).click();
    await expect(visor(page)).toHaveAttribute('data-escena', 'panticosa', { timeout: 30_000 });
    await expect(visor(page).locator('[data-ficha]')).toContainText('Petrosos');
    await expect(visor(page).getByRole('button', { name: 'Panticosa' })).toHaveAttribute('aria-pressed', 'true');
    await visor(page).getByRole('button', { name: 'Formigal' }).click();
    await expect(visor(page)).toHaveAttribute('data-escena', 'formigal', { timeout: 30_000 });
  });

  test('se maneja con el teclado', async ({ page }) => {
    await cargar(page, '/estacion/navafria/');
    const escala = visor(page).locator('[data-escala]');
    const lienzo = visor(page).locator('[data-lienzo]');
    const antes = await escala.textContent();
    await lienzo.focus();
    for (let i = 0; i < 4; i++) await page.keyboard.press('+');
    await expect(escala).not.toHaveText(antes!);
    await page.keyboard.press('Home');
    await expect(escala).toHaveText(antes!);
    // ? abre la ayuda
    await page.keyboard.press('?');
    await expect(visor(page).locator('[data-ayuda]')).toBeVisible();
    await expect(visor(page).getByRole('button', { name: 'Cómo moverse por el mapa' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  test('la rueda desplaza la página salvo con Ctrl', async ({ page }) => {
    await cargar(page, '/estacion/navafria/');
    const caja = (await visor(page).boundingBox())!;
    await page.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2);
    const y = await page.evaluate(() => scrollY);
    await page.mouse.wheel(0, 200);
    await expect(visor(page).locator('[data-aviso]')).toBeVisible();
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(y);
  });

  test('capas: se pueden ocultar los nombres', async ({ page }) => {
    await cargar(page, '/estacion/sierra-nevada/');
    await visor(page).getByTitle('Capas').click();
    await visor(page).getByLabel('Nombres').uncheck();
    await visor(page).locator('[data-lienzo]').focus();
    await page.keyboard.press('-');
    await expect(visor(page).locator('.et:not([hidden])')).toHaveCount(0);
  });

  test('sin errores de accesibilidad con el visor cargado', async ({ page }) => {
    await cargar(page, '/estacion/sierra-nevada/');
    const r = await new AxeBuilder({ page })
      .include('visor-3d')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });
});

test.describe('móvil', () => {
  test.skip(({ isMobile }) => !isMobile, 'Táctil');

  test('muestra el póster y abre el visor a pantalla completa', async ({ page }) => {
    await page.goto('/estacion/navafria/');
    await visor(page).scrollIntoViewIfNeeded();
    const explorar = visor(page).getByRole('button', { name: 'Explorar en 3D' });
    await expect(explorar).toBeVisible();
    await expect(visor(page)).toHaveAttribute('data-estado', 'espera');
    await expect(visor(page).getByTitle('Capas')).toBeHidden();
    await explorar.click();
    await expect(visor(page)).toHaveAttribute('data-estado', 'listo', { timeout: 60_000 });
    await expect(visor(page)).toHaveAttribute('data-pantalla', '1');
    await expect(visor(page)).toHaveAttribute('data-gama', 'baja');
    await visor(page)
      .getByRole('button', { name: /Salir de pantalla completa|Pantalla completa/ })
      .click();
    await expect(visor(page)).not.toHaveAttribute('data-pantalla', '1');
    await expect(explorar).toBeVisible();
  });
});

test('sin WebGL2 queda el póster con un enlace al mapa de pistas', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, tipo: string, ...resto: unknown[]) {
      return tipo === 'webgl2' ? null : (original as (...a: unknown[]) => unknown).call(this, tipo, ...resto);
    } as typeof original;
  });
  await page.goto('/estacion/sierra-nevada/');
  await expect(visor(page)).toHaveAttribute('data-estado', 'sin-webgl');
  await expect(visor(page).locator('.v3-poster')).toBeVisible();
  await expect(visor(page).getByRole('link', { name: /mapa de pistas/ })).toHaveAttribute('href', '#pistas');
});

test('sin JavaScript queda el póster', async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto('/estacion/sierra-nevada/');
  await expect(page.locator('visor-3d .v3-poster')).toBeVisible();
  await expect(page.locator('visor-3d .v3-controles')).toBeHidden();
  await ctx.close();
});
