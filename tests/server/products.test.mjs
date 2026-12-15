import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, OWNER, codeIs } from '../helpers/world.mjs';

function setup() {
  const w = world();
  w.g.touchLogin(w.as(OWNER));
  const owner = w.as(OWNER);
  return { ...w, owner, p: w.g.createPool(owner, { name: 'A', volume_m3: 48 }), q: w.g.createPool(owner, { name: 'B', volume_m3: 30 }) };
}

test('a new pool gets the 14 default products', () => {
  const { g, owner, p } = setup();
  assert.equal(g.listProducts(owner, p.id).length, 14);
});

test('add then edit a product', () => {
  const { g, owner, p } = setup();
  const x = g.saveProduct(owner, p.id, { name: 'Chlorilong Summer', brand: 'Bayrol', category: 'chlorine_slow', form: 'tablet' });
  g.saveProduct(owner, p.id, { id: x.id, name: 'Chlorilong Summer 250', brand: 'Bayrol', category: 'chlorine_slow', form: 'tablet', concentration: '90 %' });
  const found = g.listProducts(owner, p.id).find((r) => r.id === x.id);
  assert.equal(found.name, 'Chlorilong Summer 250');
  assert.equal(found.concentration, '90 %');
});

test("editing another pool's product is NOT_FOUND", () => {
  const { g, owner, p, q } = setup();
  const other = g.listProducts(owner, q.id)[0];
  assert.throws(() => g.saveProduct(owner, p.id, { id: other.id, name: 'X', category: 'other', form: 'other' }), codeIs('NOT_FOUND'));
});

test('delete hides the product', () => {
  const { g, owner, p } = setup();
  const x = g.listProducts(owner, p.id)[0];
  g.deleteProduct(owner, p.id, x.id);
  assert.equal(g.listProducts(owner, p.id).length, 13);
});

test('invalid category or form is VALIDATION', () => {
  const { g, owner, p } = setup();
  assert.throws(() => g.saveProduct(owner, p.id, { name: 'X', category: 'magic', form: 'liquid' }), codeIs('VALIDATION'));
  assert.throws(() => g.saveProduct(owner, p.id, { name: 'X', category: 'other', form: 'gas' }), codeIs('VALIDATION'));
  assert.throws(() => g.saveProduct(owner, p.id, { name: '', category: 'other', form: 'liquid' }), codeIs('VALIDATION'));
});
