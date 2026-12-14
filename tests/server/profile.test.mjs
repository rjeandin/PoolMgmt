import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, OWNER, codeIs } from '../helpers/world.mjs';

function setup() {
  const w = world();
  w.g.touchLogin(w.as(OWNER));
  const p = w.g.createPool(w.as(OWNER), { name: 'Desjoyaux', volume_m3: 48 });
  w.g.inviteAccount(w.as(OWNER), 'r@gmail.com');
  w.g.inviteMember(w.as(OWNER), p.id, 'r@gmail.com', 'reader');
  return { ...w, p, owner: w.as(OWNER), reader: w.as('r@gmail.com') };
}

test('rename is visible in listMyPools', () => {
  const { g, p, owner } = setup();
  g.updatePool(owner, p.id, { name: 'Piscine maison' });
  assert.equal(g.listMyPools(owner)[0].name, 'Piscine maison');
});

test('updatePool validates volume and shape', () => {
  const { g, p, owner } = setup();
  assert.throws(() => g.updatePool(owner, p.id, { volume_m3: 0 }), codeIs('VALIDATION'));
  assert.throws(() => g.updatePool(owner, p.id, { shape: 'triangle' }), codeIs('VALIDATION'));
  assert.throws(() => g.updatePool(owner, p.id, { name: '' }), codeIs('VALIDATION'));
});

test('dimensions are read back as an object', () => {
  const { g, p, owner } = setup();
  g.updatePool(owner, p.id, { shape: 'rect_flat', dimensions: { length: 10, width: 5, depth: 1.5 }, volume_m3: 75 });
  const d = g.getPoolDetails(owner, p.id);
  assert.equal(d.pool.shape, 'rect_flat');
  assert.equal(d.pool.volume_m3, 75);
  assert.equal(d.pool.dimensions.width, 5);
  assert.equal(d.role, 'admin');
});

test('equipment changes are dated and keep history', () => {
  const { g, p, owner, clock } = setup();
  g.setEquipment(owner, p.id, 'cover', { subtype: 'bubble', details: {} });
  clock.t = new Date('2026-12-20T10:00:00Z');
  g.setEquipment(owner, p.id, 'cover', { subtype: 'bubble_opaque', details: { color: 'noire' } });
  const h = g.listEquipmentHistory(owner, p.id, 'cover');
  assert.equal(h.length, 2);
  assert.equal(h[0].subtype, 'bubble_opaque');
  assert.equal(h[1].valid_to, '2026-12-20T10:00:00.000Z');
  const d = g.getPoolDetails(owner, p.id);
  assert.equal(d.equipment.cover.subtype, 'bubble_opaque');
  assert.equal(d.equipment.cover.details.color, 'noire');
  assert.equal(d.equipment.robot, null);
});

test('unknown kind or subtype is VALIDATION', () => {
  const { g, p, owner } = setup();
  assert.throws(() => g.setEquipment(owner, p.id, 'cover', { subtype: 'tent' }), codeIs('VALIDATION'));
  assert.throws(() => g.setEquipment(owner, p.id, 'jacuzzi', { subtype: 'none' }), codeIs('VALIDATION'));
});

test('a reader can read but not change equipment or pool', () => {
  const { g, p, reader } = setup();
  assert.equal(g.getPoolDetails(reader, p.id).role, 'reader');
  assert.throws(() => g.setEquipment(reader, p.id, 'cover', { subtype: 'bubble' }), codeIs('FORBIDDEN'));
  assert.throws(() => g.updatePool(reader, p.id, { name: 'X' }), codeIs('FORBIDDEN'));
});
