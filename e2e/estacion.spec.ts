// Ficha de estación: secciones, mapa de pistas, datos estructurados, estado recalculado y ruta desde la ubicación guardada
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('ficha completa de una estación alpina con trazado', async ({ page }) => {
  await page.goto('/estacion/candanchu/');
  await expect(page).toHaveTitle(/^Candanchú · /);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Candanchú');

  // Migas: Estaciones > Pirineo > Candanchú
  const migas = page.getByRole('navigation', { name: 'Migas de pan' });
  await expect(migas.getByRole('link', { name: 'Pirineo' })).toHaveAttribute('href', '/zona/pirineo/');

  // Cada enlace del índice lleva a una sección que existe
  const indice = page.getByRole('navigation', { name: 'Secciones de la ficha' });
  const enlaces = indice.getByRole('link');
  for (const href of await enlaces.evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).hash))) {
    await expect(page.locator(href)).toHaveCount(1);
  }
  await indice.getByRole('link', { name: 'Precios' }).click();
  await expect(page.getByRole('heading', { name: 'Precios', level: 2 })).toBeInViewport();
  await expect(indice.getByRole('link', { name: 'Precios' })).toHaveAttribute('aria-current', 'location');

  // Datos estructurados
  const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
  const tipos = ld.map((t) => (JSON.parse(t) as { '@type': string })['@type']);
  expect(tipos).toEqual(['SkiResort', 'BreadcrumbList']);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /^Candanchú \(Aísa, Huesca\)/);

  // Mapa de pistas: se carga al acercarse y dibuja las pistas
  const mapa = page.locator('mapa-pistas');
  await mapa.scrollIntoViewIfNeeded();
  await expect(mapa).toHaveAttribute('data-estado', 'listo');
  await expect(mapa.locator('path.leaflet-interactive').first()).toBeAttached();

  // Lista de pistas plegable, con el desnivel y la pendiente medidos sobre el relieve
  const rojas = page.locator('#pistas details').filter({ hasText: 'Rojas' });
  await rojas.locator('summary').click();
  const tabla = rojas.getByRole('table');
  await expect(tabla.getByRole('columnheader', { name: 'Desnivel' })).toBeVisible();
  await expect(tabla.getByRole('columnheader', { name: 'Pendiente' })).toBeVisible();
  await expect(tabla.locator('tbody tr').first().locator('td').nth(2)).toHaveText(/^\d[\d.]* m$/);
  await expect(page.locator('#fuentes')).toContainText('MDT05 del IGN');
});

test('estación nórdica: circuitos en vez de pistas y sin remontes', async ({ page }) => {
  await page.goto('/estacion/navafria/');
  await expect(page.getByRole('heading', { name: 'Circuitos', level: 2 })).toBeVisible();
  await expect(page.locator('.cabeza')).not.toContainText('Remontes');
  await expect(page.locator('.cabeza .lugar')).toContainText('Esquí nórdico');
});

test('estación sin trazado en OpenStreetMap', async ({ page }) => {
  await page.goto('/estacion/linza/');
  await expect(page.locator('mapa-pistas')).toHaveCount(0);
  await expect(page.locator('#pistas')).toContainText('OpenStreetMap todavía no tiene dibujado');
});

test('estación cerrada: sin temporada ni horario', async ({ page }) => {
  await page.goto('/estacion/el-morredero/');
  await expect(page.locator('.cabeza .insignia')).toHaveText('Cerrada esta temporada');
  await expect(page.locator('#temporada')).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Secciones de la ficha' })).not.toContainText('Temporada');
});

test('el estado se recalcula con la fecha de quien visita', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-06-01T12:00:00'));
  await page.goto('/estacion/candanchu/');
  await expect(page.locator('.cabeza .insignia')).toHaveText('Temporada terminada');
  await expect(page.locator('.cabeza .insignia')).toHaveAttribute('data-clave', 'cerrada');
});

test('con una ubicación guardada, «Cómo llegar» sale de ella', async ({ page }) => {
  await page.addInitScript(() => {
    const u = { lat: 41.6488, lng: -0.8891, nombre: 'Zaragoza', origen: 'ciudad', t: Date.now() };
    localStorage.setItem('esqui-es:ubicacion', JSON.stringify(u));
  });
  await page.goto('/estacion/candanchu/');
  await expect(page.locator('[data-distancia]')).toHaveText(/^A \d+ km en línea recta de Zaragoza\.$/);
  await expect(page.locator('[data-ruta]').first()).toHaveAttribute('href', /origin=41\.6488/);
});

test.describe('zonas, comparar y acerca', () => {
  test('la zona lista sus estaciones y enlaza las demás', async ({ page }) => {
    await page.goto('/zona/pirineo/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Estaciones de esquí del Pirineo');
    await expect(page.locator('[data-lista] > li')).toHaveCount(26);
    await expect(page.getByRole('link', { name: 'Candanchú' }).first()).toHaveAttribute('href', '/estacion/candanchu/');
    const otras = page.getByRole('navigation', { name: 'Otras zonas' });
    await expect(otras.getByRole('link')).toHaveCount(5);
    await otras.getByRole('link', { name: 'Sierra Nevada' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Estaciones de esquí de Sierra Nevada');
  });

  test('las migas de la ficha llevan a su zona', async ({ page }) => {
    await page.goto('/estacion/navacerrada/');
    await page.getByRole('navigation', { name: 'Migas de pan' }).getByRole('link', { name: 'Sistema Central' }).click();
    await expect(page).toHaveURL(/\/zona\/sistema-central\/$/);
  });

  test('comparar: barras de precio y tabla ordenable', async ({ page }) => {
    await page.goto('/comparar/');
    const alpinas = page.getByRole('list', { name: /estaciones alpinas, de más barato/ });
    const precios = (await alpinas.locator('.valor').allTextContents()).map((t) =>
      Number(t.replace(/[^\d,]/g, '').replace(',', '.')),
    );
    expect(precios.length).toBeGreaterThan(10);
    expect(precios).toEqual([...precios].sort((a, b) => a - b));

    const tabla = page.locator('#tabla-comparar');
    await tabla.getByRole('button', { name: 'Cota máx.' }).click();
    await expect(tabla.locator('th', { hasText: 'Cota máx.' })).toHaveAttribute('aria-sort', /ascending|descending/);
  });

  test('acerca explica fuentes, licencias y privacidad', async ({ page }) => {
    await page.goto('/acerca/');
    for (const t of ['De dónde salen los datos', 'Mapas y licencias', 'Privacidad'])
      await expect(page.getByRole('heading', { name: t, level: 2 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'ODbL' })).toBeVisible();
  });
});
