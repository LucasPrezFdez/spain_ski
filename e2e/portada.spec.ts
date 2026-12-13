// Portada: listado sin JavaScript, filtros (y su memoria), ubicación, resumen «Cerca de…», mapa y redirecciones
import { expect, test, type Page } from '@playwright/test';

// El estado («Abierta hoy») depende del día: se fija el del último parte
const HOY = new Date('2026-12-08T11:00:00');
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(HOY);
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

const filas = (page: Page) => page.locator('[data-lista] > li:not([hidden])');
const nombres = (page: Page) => filas(page).locator('.nombre').allTextContents();

test.describe('sin JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('lista las 48 estaciones con las abiertas primero, sin filtros ni mapa', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('[data-lista] > li')).toHaveCount(48);
    // Las abiertas (según el día de la compilación) van antes que las demás
    const claves = await page
      .locator('[data-lista] .insignia')
      .evaluateAll((l) => l.map((x) => x.getAttribute('data-clave')));
    const primeraNoAbierta = claves.findIndex((c) => c !== 'abierta');
    expect(claves.slice(primeraNoAbierta)).not.toContain('abierta');
    await expect(page.locator('[data-filtros]')).toBeHidden();
    await expect(page.locator('mapa-espana')).toBeHidden();
    await expect(page.getByRole('link', { name: 'Candanchú', exact: true })).toHaveAttribute(
      'href',
      '/estacion/candanchu/',
    );
  });
});

test('los filtros reducen el listado, se reflejan en la dirección y se recuerdan', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('[data-recuento]')).toHaveText(/^\d+ de 48 estaciones$/);
  const inicial = await filas(page).count();

  await page.getByRole('radio', { name: 'Nórdicas' }).check();
  await expect(filas(page).first()).toContainText('Nórdica');
  expect(await filas(page).count()).toBeLessThan(inicial);
  await expect(page).toHaveURL(/tipo=nordica/);

  await page.getByRole('radio', { name: 'Todas' }).check();
  await page.getByRole('checkbox', { name: /Solo abiertas hoy/ }).check();
  for (const insignia of await filas(page).locator('.insignia').all()) await expect(insignia).toHaveText('Abierta hoy');

  await page.getByRole('searchbox', { name: /Buscar por nombre/ }).fill('zzzz');
  await expect(page.locator('[data-vacio]')).toBeVisible();
  await page.getByRole('button', { name: 'Quitar filtros' }).click();
  await expect(page.locator('[data-vacio]')).toBeHidden();

  await page.getByRole('combobox', { name: 'Ordenar por' }).selectOption('precio');
  await page.goto('/');
  await expect(page.getByRole('combobox', { name: 'Ordenar por' })).toHaveValue('precio');
  await expect(page).toHaveURL(/orden=precio/);
});

test('la búsqueda no distingue tildes', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('searchbox', { name: /Buscar por nombre/ }).fill('candanchu');
  expect((await nombres(page)).map((x) => x.trim())).toEqual(['Candanchú']);
});

test('?desde=Zaragoza ordena por distancia, resume las cercanas y se puede olvidar', async ({ page }) => {
  await page.goto('/?desde=Zaragoza');
  const cerca = page.locator('[data-cerca]');
  await expect(cerca.getByRole('heading', { level: 2 })).toHaveText('Cerca de Zaragoza');
  await expect(cerca.locator('.punto')).toHaveCount(3);
  await expect(page.getByRole('combobox', { name: 'Ordenar por' })).toHaveValue('distancia');
  await expect(filas(page).first().locator('.distancia-js')).toHaveText(/^a \d+ km$/);

  // Las distancias van de menor a mayor
  const km = (await filas(page).locator('.distancia-js').allTextContents()).map((t) => Number(t.replace(/\D/g, '')));
  expect(km).toEqual([...km].sort((a, b) => a - b));

  // La ubicación se recuerda en la siguiente visita
  await page.goto('/');
  await expect(cerca).toBeVisible();
  await expect(page.locator('#ubic-entrada')).toHaveValue('Zaragoza');

  await cerca.getByRole('button', { name: 'Olvidar mi ubicación' }).click();
  await expect(cerca).toBeHidden();
  await expect(page.locator('.distancia-js')).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Ordenar por' })).toHaveValue('estado');
  await page.reload();
  await expect(cerca).toBeHidden();
});

test('elegir una ciudad en el buscador reordena el listado', async ({ page }) => {
  await page.goto('/');
  await page.locator('#ubic-entrada').fill('Granada');
  await page
    .getByRole('option', { name: /^Granada/ })
    .first()
    .click();
  await expect(page.locator('[data-cerca] h2')).toHaveText('Cerca de Granada');
  await expect(filas(page).first().locator('.nombre')).toHaveText(/Sierra Nevada/);
  await expect(page).toHaveURL(/desde=Granada/);
});

test('el mapa pinta una chincheta por estación visible', async ({ page }) => {
  await page.goto('/');
  const mapa = page.locator('mapa-espana');
  await mapa.scrollIntoViewIfNeeded();
  await expect(mapa).toHaveAttribute('data-estado', 'listo');
  await expect(mapa.locator('.marcador')).toHaveCount(await filas(page).count());
  await page.getByRole('radio', { name: 'Nórdicas' }).check();
  await expect(mapa.locator('.marcador')).toHaveCount(await filas(page).count());
});

test('los enlaces antiguos /#id llevan a la ficha', async ({ page }) => {
  await page.goto('/#candanchu');
  await expect(page).toHaveURL(/\/estacion\/candanchu\/$/);
});

test('desde la página de error, elegir ciudad lleva a la portada ordenada', async ({ page }) => {
  await page.goto('/no-existe/');
  await page.locator('#ubic-404-entrada').fill('Huesca');
  await page
    .getByRole('option', { name: /^Huesca/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/\?.*desde=Huesca/);
  await expect(page.locator('[data-cerca] h2')).toHaveText('Cerca de Huesca');
});

test('el titular y el parte de hoy cuentan las abiertas con la fecha de quien visita', async ({ page }) => {
  await page.goto('/');
  const n = await page.locator('[data-lista] .insignia[data-clave="abierta"]').count();
  // Con el parte caducado no se sabe cuántas abren: el titular dice cuántas estaciones hay
  await expect(page.locator('[data-titular]')).toHaveText(
    n === 0
      ? /^(Hoy no hay estaciones abiertas|48 estaciones de esquí en España)$/
      : n === 1
        ? '1 estación de esquí abierta hoy'
        : `${n} estaciones de esquí abiertas hoy`,
  );
  if (n > 0) await expect(page.locator('[data-parte-lista] li')).toHaveCount(n);
  // Por defecto, las abiertas primero
  await expect(page.getByRole('combobox', { name: 'Ordenar por' })).toHaveValue('estado');
  if (n > 0) await expect(filas(page).first().locator('.insignia')).toHaveAttribute('data-clave', 'abierta');
});

test('al pasar por un marcador del mapa se destaca su fila', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Sin puntero en móvil');
  await page.goto('/');
  const mapa = page.locator('mapa-espana');
  await mapa.scrollIntoViewIfNeeded();
  await expect(mapa).toHaveAttribute('data-estado', 'listo');
  await mapa.locator('.leaflet-marker-icon', { hasText: 'Sierra Nevada' }).dispatchEvent('mouseover');
  await expect(page.locator('[data-lista] > li[data-desde-mapa]')).toHaveCount(1);
  await expect(page.locator('[data-lista] > li[data-desde-mapa] .nombre')).toHaveText('Sierra Nevada');
});
