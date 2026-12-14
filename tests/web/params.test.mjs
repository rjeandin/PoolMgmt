import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGas } from '../helpers/gas-loader.mjs';
import * as web from '../../web/js/params.js';

const g = loadGas();
const plain = (x) => JSON.parse(JSON.stringify(x));

test('page and server share the same parameter list and default bands', () => {
  assert.deepEqual(web.PARAMS.map((p) => [p.key, p.label, p.unit, p.min, p.max, p.group]), plain(g.PARAMS));
  assert.deepEqual(plain(web.DEFAULT_BANDS), plain(g.DEFAULT_BANDS));
});

test('page and server compute the same bands, colours and derived values', () => {
  for (let c = 0; c <= 200; c += 7) assert.deepEqual(plain(web.fcBands(c)), plain(g.fcBands(c)), `cya ${c}`);
  const samples = [
    { fc: 1.2, tc: 1.5, ph: 7.5, temp: 27, ch: 300, ta: 100 },
    { ph: 7.9, temp: 12, ch: 900, ta: 72, cya: 5, salt: 4 },
    { ph: 7.0, temp: 30, ch: 100, ta: 20, cya: 90 },
    { fc: 2, tc: 1 },
  ];
  for (const s of samples) assert.deepEqual(plain(web.deriveValues(s)), plain(g.deriveValues(s)));
  for (const [k, b] of Object.entries(web.DEFAULT_BANDS)) {
    for (const v of [-1, 0, 0.1, 0.25, 7.2, 7.5, 50, 100, 600, 700]) assert.equal(web.classify(v, b), g.classify(v, b), `${k} ${v}`);
  }
});
