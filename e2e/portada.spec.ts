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
  test('lista las 48 estaciones por orden alfabético, sin filtros ni mapa', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('[data-lista] > li')).toHaveCount(48);
    const n = (await nombres(page)).map((x) => x.trim());
    expect(n).toEqual([...n].sort((a, b) => a.localeCompare(b, 'es')));
    await expect(page.locator('[data-filtros]')).toBeHidden();
    await expect(page.locator('mapa-espana')).toBeHidden();
    await expect(page.getByRole('link', { name: 'Candanchú' })).toHaveAttribute('href', '/estacion/candanchu/');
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
  await expect(page.getByRole('combobox', { name: 'Ordenar por' })).toHaveValue('nombre');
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
