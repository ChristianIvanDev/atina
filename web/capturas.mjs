// Uso: node capturas.mjs   Con la página servida en el puerto 4364. Escribe la foto del README y la vista previa.
import { chromium } from '@playwright/test';

const sitio = 'http://127.0.0.1:4364/';
const aceptar = () => localStorage.setItem('atina:descargo:v1', '2026-01-01');
const n = await chromium.launch({ channel: 'chrome' });
const abrir = async (width, height, extra) => {
  const p = await (await n.newContext({ viewport: { width, height }, colorScheme: 'light', reducedMotion: 'reduce', ...extra })).newPage();
  await p.addInitScript(aceptar);
  await p.goto(sitio);
  await p.locator('.lista').first().waitFor();
  return p;
};
await Promise.all([
  abrir(1280, 1180).then((p) => p.screenshot({ path: '../docs/demo.png' })),
  abrir(1200, 630).then(async (p) => {
    await p.evaluate(() => {
      document.querySelectorAll('.ejemplos, .portada form, main, footer').forEach((e) => { e.style.display = 'none'; });
      document.querySelector('.portada').style.cssText = 'min-height:630px;padding:64px 50px';
      document.querySelector('h1').style.cssText = 'font-size:108px;margin:70px 0 30px;max-width:10em';
      const e = document.querySelector('.entrada');
      e.style.cssText = 'font-size:34px;line-height:1.4;max-width:30em';
      e.textContent = 'La misma búsqueda en dos buscadores. Personas ya calificaron qué productos sirven: mira cuál atina más.';
    });
    await p.screenshot({ path: 'public/og.png' });
  }),
]);
await n.close();
