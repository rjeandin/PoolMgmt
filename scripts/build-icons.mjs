// Génère les PNG de l'icône à partir de web/icons/icon.svg (Playwright Chromium).
import { readFileSync } from 'node:fs';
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
await browser.close();
console.log('icônes générées');
