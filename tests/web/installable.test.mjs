import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const WEB = new URL('../../web/', import.meta.url);
const read = (p) => readFileSync(new URL(p, WEB));
const pngSize = (buf) => ({ w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) });

test('manifest declares a standalone app with its icons', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.name, 'PoolMgmt');
  assert.equal(m.short_name, 'PoolMgmt');
  assert.equal(m.display, 'standalone');
  assert.equal(m.start_url, './');
  assert.equal(m.theme_color, '#0b6fa4');
  assert.equal(m.background_color, '#ffffff');
  assert.deepEqual(m.icons.map((i) => i.sizes), ['192x192', '512x512']);
  for (const i of m.icons) assert.ok(existsSync(new URL(i.src, WEB)), i.src);
});

test('icons are PNG files of the declared sizes', () => {
  assert.deepEqual(pngSize(read('icons/apple-touch-icon.png')), { w: 180, h: 180 });
  assert.deepEqual(pngSize(read('icons/icon-192.png')), { w: 192, h: 192 });
  assert.deepEqual(pngSize(read('icons/icon-512.png')), { w: 512, h: 512 });
  assert.equal(read('icons/apple-touch-icon.png').subarray(1, 4).toString(), 'PNG');
});

test('index.html has the iOS home-screen tags', () => {
  const html = read('index.html').toString();
  for (const needle of [
    '<html lang="fr">', 'viewport-fit=cover', '<link rel="manifest" href="manifest.webmanifest">',
    '<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">',
    '<meta name="apple-mobile-web-app-capable" content="yes">',
    '<meta name="apple-mobile-web-app-title" content="PoolMgmt">', '<meta name="theme-color"',
    'https://accounts.google.com/gsi/client', '<main id="app">', '<footer id="version">',
    '<script type="module" src="js/app.js">',
  ]) assert.ok(html.includes(needle), needle);
});
