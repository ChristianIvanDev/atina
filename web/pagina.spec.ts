import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const abrir = async (page: Page, aceptar = true) => {
  const fallas: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') fallas.push(m.text()); });
  page.on('pageerror', (e) => fallas.push(String(e)));
  if (aceptar) await page.addInitScript(() => localStorage.setItem('atina:descargo:v1', '2026-01-01'));
  await page.goto('./');
  return fallas;
};
const lado = (page: Page, i: number) => page.locator('.lado').nth(i);

test('pide aceptar el descargo antes de usarse', async ({ page }) => {
  await abrir(page, false);
  const aviso = page.getByRole('dialog');
  await expect(aviso).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(aviso).toBeVisible();
  await aviso.getByRole('checkbox').check();
  await aviso.getByRole('button', { name: 'Acepto y continúo' }).click();
  await expect(aviso).toBeHidden();
  await page.reload();
  await expect(page.locator('.lado').first()).toBeVisible();
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('compara los dos buscadores y dice qué entendió', async ({ page }) => {
  const fallas = await abrir(page);
  await expect(lado(page, 0).locator('.nota b')).toHaveText('3');
  await expect(lado(page, 1).locator('.nota b')).toHaveText('7');
  await expect(lado(page, 1).locator('.entendio')).toHaveText('Entendió auriculares bluetooth');
  await expect(lado(page, 1).locator('.lista li')).toHaveCount(10);
  await page.getByRole('button', { name: 'pc haming' }).click();
  await expect(lado(page, 1).locator('.entendio')).toHaveText('Entendió pc harina');
  await expect(lado(page, 1).locator('.nota b')).toHaveText('0');
  expect(fallas).toEqual([]);
});

test('una búsqueda propia sale sin calificar, y una vacía o sin resultados se explica', async ({ page }) => {
  await abrir(page);
  const caja = page.getByRole('searchbox');
  await caja.fill('<img src=x onerror=alert(1)> cafetera roja');
  await expect(page.getByText('Nadie ha calificado esta búsqueda')).toBeVisible();
  await expect(page.locator('.nota')).toHaveCount(0);
  await caja.fill('***');
  await expect(page.getByText('No encontró nada.').first()).toBeAttached();
  await caja.fill('   ');
  await expect(page.getByText('Escribe algo arriba para comparar.')).toBeVisible();
  await page.getByRole('button', { name: 'Otra al azar' }).click();
  await expect(page.getByText('Esta búsqueda está calificada')).toBeVisible();
});

test('se puede probar cada cambio por separado y volver', async ({ page }) => {
  await abrir(page);
  await expect(lado(page, 1).locator('.nota b')).toHaveText('7');
  await page.getByRole('button', { name: 'Probar Ignorar acentos' }).click();
  await expect(lado(page, 1).getByRole('heading')).toHaveText('Ignorar acentos');
  await expect(lado(page, 1).locator('.entendio')).toHaveText('Buscó tal como lo escribiste');
  await page.getByRole('button', { name: 'Volver a Atina completo' }).click();
  await expect(lado(page, 1).locator('.nota b')).toHaveText('7');
  await expect(page.locator('.cambio')).toHaveCount(10);
});

test('si el catálogo no carga, lo dice', async ({ page }) => {
  await page.route('**/*.jsonl', (r) => r.fulfill({ status: 404, body: '' }));
  await abrir(page);
  await expect(page.getByRole('alert')).toContainText('No se pudo cargar el catálogo');
});

test('en celular se ve una lista a la vez', async ({ page, isMobile }) => {
  test.skip(!isMobile);
  await abrir(page);
  await expect(lado(page, 1).locator('.lista')).toBeVisible();
  await expect(lado(page, 0).locator('.lista')).toBeHidden();
  await page.getByRole('button', { name: 'Ver esta lista' }).first().click();
  await expect(lado(page, 0).locator('.lista')).toBeVisible();
  await expect(lado(page, 1).locator('.lista')).toBeHidden();
});

test('nada sale a otros sitios', async ({ page }) => {
  const fuera: string[] = [];
  page.on('request', (r) => { if (new URL(r.url()).protocol.startsWith('http') && new URL(r.url()).origin !== new URL(page.url() === 'about:blank' ? r.url() : page.url()).origin) fuera.push(r.url()); });
  await abrir(page);
  await page.getByRole('searchbox').fill('mesa plegable');
  await expect(lado(page, 1).locator('.lista')).toBeVisible();
  expect(fuera).toEqual([]);
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`accesible y sin desbordes (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await abrir(page);
    await expect(lado(page, 1).locator('.nota b')).toHaveText('7');
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
    for (const width of [320, 768, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    }
  });
}
