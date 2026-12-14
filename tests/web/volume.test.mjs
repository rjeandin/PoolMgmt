import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeVolume, parseNum, SHAPE_FIELDS } from '../../web/js/volume.js';

test('rect_flat', () => assert.equal(computeVolume('rect_flat', { length: 10, width: 5, depth: 1.5 }), 75));
test('rect_slope', () => assert.equal(computeVolume('rect_slope', { length: 10, width: 5, depth_min: 1, depth_max: 2 }), 75));
test('rect_zones', () => assert.equal(computeVolume('rect_zones', {
  width: 5, zones: [{ length: 4, depth_start: 1, depth_end: 1 }, { length: 3, depth_start: 1, depth_end: 2 }, { length: 3, depth_start: 2, depth_end: 2 }],
}), 72.5));
test('round', () => assert.equal(computeVolume('round', { diameter: 4, depth_min: 1.2, depth_max: 1.2 }), 15.1));
test('oval', () => assert.equal(computeVolume('oval', { length: 6, width: 3, depth_min: 1.2, depth_max: 1.2 }), 17));
test('freeform', () => assert.equal(computeVolume('freeform', { length: 8, width: 4, depth_min: 1, depth_max: 2, coef: 0.85 }), 40.8));
test('freeform default coef is 0.85', () => assert.equal(computeVolume('freeform', { length: 8, width: 4, depth_min: 1, depth_max: 2 }), 40.8));
test('l_shape', () => assert.equal(computeVolume('l_shape', { a: { length: 8, width: 4, depth: 1.5 }, b: { length: 3, width: 2, depth: 1 } }), 54));
test('parseNum accepts a decimal comma', () => {
  assert.equal(parseNum('4,5'), 4.5);
  assert.equal(parseNum(' 10 '), 10);
  assert.ok(Number.isNaN(parseNum('')));
  assert.ok(Number.isNaN(parseNum('abc')));
});
test('negative or missing values give NaN', () => {
  assert.ok(Number.isNaN(computeVolume('rect_flat', { length: 10, width: 5, depth: -1 })));
  assert.ok(Number.isNaN(computeVolume('rect_flat', { length: 10, width: 5 })));
  assert.ok(Number.isNaN(computeVolume('nope', {})));
});
test('every shape has labelled fields', () => {
  for (const s of ['rect_flat', 'rect_slope', 'rect_zones', 'round', 'oval', 'freeform', 'l_shape']) assert.ok(SHAPE_FIELDS[s]?.label, s);
});
