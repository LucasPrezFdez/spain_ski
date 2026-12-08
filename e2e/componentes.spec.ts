// Comportamiento de los componentes interactivos del sistema de diseño (en /sistema/)
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/sistema/');
});

test.describe('tabla ordenable', () => {
  test('ordena con el teclado, refleja aria-sort y lo anuncia', async ({ page }) => {
    const tabla = page.locator('#tabla-muestra');
    const precio = tabla.getByRole('columnheader', { name: /Forfait 1 día/ });
    const boton = precio.getByRole('button');
    await boton.focus();
    await page.keyboard.press('Enter');
    await expect(precio).toHaveAttribute('aria-sort', 'ascending');
    await expect(tabla.getByRole('columnheader', { name: /Estación/ })).not.toHaveAttribute('aria-sort');
    await expect(tabla.locator('[data-aviso-orden]')).toHaveText('Ordenada por Forfait 1 día, de menor a mayor.');

    const precios = async () =>
      (
        await tabla
          .locator('tbody tr td:last-child')
          .evaluateAll((tds) => tds.map((td) => (td as HTMLElement).dataset.valor))
      )
        .filter((v) => v !== '')
        .map(Number);
    const asc = await precios();
    expect(asc).toEqual([...asc].sort((a, b) => a - b));

    await page.keyboard.press('Enter');
    await expect(precio).toHaveAttribute('aria-sort', 'descending');
    const desc = await precios();
    expect(desc).toEqual([...desc].sort((a, b) => b - a));
    // Las filas sin precio siguen al final
    const ultimas = await tabla
      .locator('tbody tr td:last-child')
      .evaluateAll((tds) => tds.map((td) => td.textContent?.trim()));
    const primeraSinPrecio = ultimas.indexOf('Consultar');
    if (primeraSinPrecio >= 0) expect(ultimas.slice(primeraSinPrecio).every((t) => t === 'Consultar')).toBe(true);
  });
});

test.describe('buscador de ubicación', () => {
  test('sugiere ciudades sin tildes y se maneja con el teclado', async ({ page }) => {
    const campo = page.getByRole('combobox', { name: '¿Desde dónde sales?' });
    await campo.fill('avila');
    await expect(campo).toHaveAttribute('aria-expanded', 'true');
    const opciones = page.getByRole('option');
    await expect(opciones.first()).toContainText('Ávila');
    await page.keyboard.press('ArrowDown');
    await expect(opciones.first()).toHaveAttribute('aria-selected', 'true');
    await expect(campo).toHaveAttribute('aria-activedescendant', /ubic-muestra-lista-0/);
    await page.keyboard.press('Enter');
    await expect(campo).toHaveValue('Ávila');
    await expect(campo).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('status').filter({ hasText: 'Ávila' })).toBeVisible();
    await expect(page.locator('#cercanas-muestra li')).toHaveCount(3);
  });

  test('acepta coordenadas y avisa si caen fuera de España', async ({ page }) => {
    const campo = page.getByRole('combobox', { name: '¿Desde dónde sales?' });
    await campo.fill('48.85, 2.35');
    await expect(page.getByRole('status').filter({ hasText: 'fuera de España' })).toBeVisible();
    await campo.fill('42.57, -0.55');
    await expect(page.getByRole('option').first()).toContainText('Usar las coordenadas 42.5700, -0.5500');
    await page.keyboard.press('Enter');
    await expect(page.locator('#cercanas-muestra li').first()).toContainText(/Candanchú|Astún/);
  });

  test('Esc cierra las sugerencias y, con la lista cerrada, borra el texto', async ({ page }) => {
    const campo = page.getByRole('combobox', { name: '¿Desde dónde sales?' });
    await campo.fill('zar');
    await expect(campo).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(campo).toHaveAttribute('aria-expanded', 'false');
    await expect(campo).toHaveValue('zar');
    await page.keyboard.press('Escape');
    await expect(campo).toHaveValue('');
  });

  test('usa la geolocalización si se concede', async ({ page, context }) => {
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 41.65, longitude: -0.89 });
    await page.locator('#buscador').getByRole('button', { name: 'Usar mi ubicación' }).click();
    await expect(page.getByRole('combobox', { name: '¿Desde dónde sales?' })).toHaveValue(
      'Tu ubicación (cerca de Zaragoza)',
    );
    await expect(page.locator('#cercanas-muestra li')).toHaveCount(3);
  });

  test('explica qué hacer si se deniega la geolocalización', async ({ page, context }) => {
    await context.clearPermissions();
    await page.locator('#buscador').getByRole('button', { name: 'Usar mi ubicación' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Escribe tu ciudad o unas coordenadas' })).toBeVisible();
  });
});

test.describe('plano oficial', () => {
  test('abre un diálogo modal, se cierra con Esc y devuelve el foco', async ({ page }) => {
    const abrir = page.getByRole('link', { name: /Plano oficial de pistas/ });
    await abrir.focus();
    await page.keyboard.press('Enter');
    const dialogo = page.getByRole('dialog', { name: 'Plano de pistas de Estación de muestra' });
    await expect(dialogo).toBeVisible();
    await expect(dialogo.getByRole('img')).toHaveAttribute('src', '/sistema/plano-muestra.svg');
    await dialogo.getByRole('button', { name: 'Tamaño real' }).click();
    await expect(dialogo.getByRole('button', { name: 'Tamaño real' })).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(dialogo).toBeHidden();
    await expect(abrir).toBeFocused();
  });
});
