// Génère les PNG de l'icône à partir de web/icons/icon.svg (Playwright Chromium).
import { readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const DIR = join(dirname(fileURLToPath(import.meta.url)), '../web/icons');
const svg = readFileSync(join(DIR, 'icon.svg'), 'utf8');
const SIZES = { 'apple-touch-icon.png': 180, 'icon-192.png': 192, 'icon-512.png': 512 };

const browser = await chromium.launch();
for (const [file, size] of Object.entries(SIZES)) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await page.setContent(`<html><body style="margin:0">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  await page.screenshot({ path: join(DIR, file), omitBackground: false });
  await page.close();
}
// Écrans de démarrage de l'iPhone (apple-touch-startup-image), en portrait : [largeur CSS, hauteur CSS, densité].
export const SPLASH = [[440, 956, 3], [430, 932, 3], [402, 874, 3], [393, 852, 3], [428, 926, 3], [390, 844, 3],
  [375, 812, 3], [414, 896, 3], [414, 896, 2], [414, 736, 3], [375, 667, 2]];
const splashHtml = (w, h) => `<html><body style="margin:0;width:${w}px;height:${h}px;display:flex;flex-direction:column;align-items:center;justify-content:center;
  background:#0b6fa4;font-family:-apple-system,'Helvetica Neue',Arial,sans-serif;color:#fff">
  <div style="width:${Math.round(w * 0.3)}px;height:${Math.round(w * 0.3)}px;border-radius:22%;overflow:hidden">${svg.replace('<svg ', '<svg width="100%" height="100%" ')}</div>
  <div style="margin-top:22px;font-size:${Math.round(w * 0.075)}px;font-weight:700;letter-spacing:.5px">PoolMgmt</div>
  <div style="margin-top:6px;font-size:${Math.round(w * 0.038)}px;opacity:.8">Votre piscine, au clair</div></body></html>`;
mkdirSync(join(DIR, 'splash'), { recursive: true });
for (const [w, h, r] of SPLASH) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: r });
  await page.setContent(splashHtml(w, h));
  await page.screenshot({ path: join(DIR, 'splash', `splash-${w * r}x${h * r}.png`) });
  await page.close();
}
await browser.close();
console.log('icônes et écrans de démarrage générés');
