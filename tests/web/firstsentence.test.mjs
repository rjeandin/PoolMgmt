import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('no regex lookbehind in page code (iOS < 16.4 would refuse to load it)', () => {
  for (const f of ['web/js/views/smart.js', 'web/js/views/measure.js', 'web/js/views/pools.js', 'web/js/app.js']) {
    assert.ok(!/\(\?<[=!]/.test(readFileSync(f, 'utf8')), f);
  }
});
