import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGas } from '../helpers/gas-loader.mjs';

const g = loadGas();

test('isCompatible: same 0.x minor is compatible, other minor is not', () => {
  assert.equal(g.isCompatible('0.1.0', '0.1.3'), true);
  assert.equal(g.isCompatible('0.1.0', '0.2.0'), false);
});

test('isCompatible: from 1.0 on, same major and minor (patch may differ)', () => {
  assert.equal(g.isCompatible('1.2.0', '1.2.5'), true);
  assert.equal(g.isCompatible('1.2.0', '1.9.1'), false);
  assert.equal(g.isCompatible('1.0.0', '2.0.0'), false);
});

test('SCHEMA_VERSION is 11 and APP_VERSION is semver', () => {
  assert.equal(g.SCHEMA_VERSION, 11);
  assert.match(g.APP_VERSION, /^\d+\.\d+\.\d+$/);
});

test('normalizeEmail trims and lowercases', () => {
  assert.equal(g.normalizeEmail('  Ami@Gmail.COM '), 'ami@gmail.com');
});

test('isValidEmail', () => {
  assert.equal(g.isValidEmail('a@b.fr'), true);
  assert.equal(g.isValidEmail('a@b'), false);
  assert.equal(g.isValidEmail(''), false);
});

test('AppError carries its code', () => {
  const e = new g.AppError('FORBIDDEN', 'x');
  assert.equal(e.code, 'FORBIDDEN');
  assert.equal(e.message, 'x');
  assert.ok(g.ERROR_CODES.includes('UPDATE_REQUIRED'));
});

test('uuid is a v4 UUID', () => {
  assert.match(g.uuid(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});
