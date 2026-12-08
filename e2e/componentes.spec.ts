// Comportamiento de los componentes interactivos del sistema de diseño (en /sistema/)
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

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
  const abrirPlano = async (page: Page) => {
    const enlace = page.getByRole('link', { name: /Plano oficial de pistas/ });
    await enlace.click();
    const dialogo = page.getByRole('dialog', { name: 'Plano de pistas de Estación de muestra' });
    const lienzo = dialogo.getByRole('region', { name: 'Plano' });
    await expect(lienzo).toHaveAttribute('data-estado', 'listo');
    return { enlace, dialogo, lienzo };
  };
  // Escala y posición de la imagen, leídas de su transform
  const vista = (page: Page) =>
    page
      .locator('#plano-muestra-titulo ~ * img, dialog img')
      .first()
      .evaluate((img) => {
        const m = /translate\(([^,]+)px, ([^)]+)px\) scale\(([^)]+)\)/.exec((img as HTMLElement).style.transform);
        return m ? { x: parseFloat(m[1]!), y: parseFloat(m[2]!), s: parseFloat(m[3]!) } : { x: 0, y: 0, s: 0 };
      });
  const escala = (page: Page) => vista(page).then((v) => v.s);

  test('se abre a pantalla completa, se cierra con Esc y devuelve el foco', async ({ page }) => {
    const enlace = page.getByRole('link', { name: /Plano oficial de pistas/ });
    await enlace.focus();
    await page.keyboard.press('Enter');
    const dialogo = page.getByRole('dialog', { name: 'Plano de pistas de Estación de muestra' });
    await expect(dialogo.getByRole('img')).toHaveAttribute('src', '/sistema/plano-muestra.svg');
    const lienzo = dialogo.getByRole('region', { name: 'Plano' });
    await expect(lienzo).toBeFocused();
    const caja = await dialogo.boundingBox();
    const pantalla = page.viewportSize()!;
    expect(caja?.width).toBe(pantalla.width);
    expect(caja?.height).toBe(pantalla.height);
    const r = await new AxeBuilder({ page })
      .include('dialog')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(r.violations.map((v) => v.id)).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(dialogo).toBeHidden();
    await expect(enlace).toBeFocused();
  });

  test('se acerca con los botones y el teclado y vuelve a verse entero', async ({ page }) => {
    const { dialogo } = await abrirPlano(page);
    const entero = await expect
      .poll(() => escala(page))
      .toBeGreaterThan(0)
      .then(() => escala(page));
    await expect(dialogo.getByRole('button', { name: 'Alejar' })).toHaveAttribute('aria-disabled', 'true');
    await dialogo.getByRole('button', { name: 'Acercar' }).click();
    await expect.poll(() => escala(page)).toBeCloseTo(entero * 1.6, 3);
    await page.keyboard.press('+');
    await expect.poll(() => escala(page)).toBeCloseTo(entero * 1.6 * 1.3, 3);
    await page.keyboard.press('-');
    await expect.poll(() => escala(page)).toBeCloseTo(entero * 1.6, 3);
    const antes = await vista(page);
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => (await vista(page)).x).toBeCloseTo(antes.x - 90, 1);
    await dialogo.getByRole('button', { name: 'Ver el plano entero' }).click();
    await expect.poll(() => escala(page)).toBeCloseTo(entero, 4);
    await expect(dialogo.getByText(`${Math.round(entero * 100)} %`)).toBeVisible();
  });

  test('se mueve arrastrando y se acerca con la rueda y el doble clic', async ({ page }) => {
    const { lienzo } = await abrirPlano(page);
    const caja = (await lienzo.boundingBox())!;
    const cx = caja.x + caja.width / 2;
    const cy = caja.y + caja.height / 2;
    await expect.poll(() => escala(page)).toBeGreaterThan(0);
    const entero = await escala(page);

    await page.mouse.dblclick(cx, cy);
    await expect.poll(() => escala(page)).toBeCloseTo(entero * 2, 3);
    // Otra vez, para que el plano sea más grande que la pantalla en los dos ejes (también en un móvil vertical)
    await page.mouse.dblclick(cx, cy);
    await expect.poll(() => escala(page)).toBeGreaterThan(entero * 2.2);

    const antes = await vista(page);
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx - 60, cy - 40, { steps: 6 });
    await page.mouse.up();
    await expect.poll(async () => (await vista(page)).x).toBeCloseTo(antes.x - 60, 0);
    await expect.poll(async () => (await vista(page)).y).toBeCloseTo(antes.y - 40, 0);

    const s = await escala(page);
    await page.mouse.wheel(0, 200);
    await expect.poll(() => escala(page)).toBeLessThan(s * 0.95);
  });

  test('se acerca pellizcando con dos dedos', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Solo en móvil (pantalla táctil)');
    const { lienzo } = await abrirPlano(page);
    await expect.poll(() => escala(page)).toBeGreaterThan(0);
    const entero = await escala(page);
    const caja = (await lienzo.boundingBox())!;
    const cx = caja.x + caja.width / 2;
    const cy = caja.y + caja.height / 2;
    const cdp = await page.context().newCDPSession(page);
    const dedos = (d: number) => [
      { x: cx - d, y: cy, id: 1 },
      { x: cx + d, y: cy, id: 2 },
    ];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: dedos(30) });
    for (const d of [45, 60, 75, 90])
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: dedos(d) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(() => escala(page)).toBeGreaterThan(entero * 2.5);
  });
});
