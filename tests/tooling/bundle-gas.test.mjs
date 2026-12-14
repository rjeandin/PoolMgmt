import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bundleGas } from '../../scripts/bundle-gas.mjs';

test('the bundle starts with a header, contains the version and ends with Main.js', () => {
  const out = bundleGas();
  assert.match(out, /^\/\/ PoolMgmt server v\d+\.\d+\.\d+ – généré, ne pas modifier/);
  assert.match(out, /var APP_VERSION = '/);
  const main = readFileSync(new URL('../../apps-script/src/Main.js', import.meta.url), 'utf8').trim();
  assert.ok(out.trim().endsWith(main));
});
