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
  g.setEquipment(owner, p.id, 'cover', { subtype: 'bubble_opaque', details: { notes: 'noire' } });
  const h = g.listEquipmentHistory(owner, p.id, 'cover');
  assert.equal(h.length, 2);
  assert.equal(h[0].subtype, 'bubble_opaque');
  assert.equal(h[1].valid_to, '2026-12-20T10:00:00.000Z');
  const d = g.getPoolDetails(owner, p.id);
  assert.equal(d.equipment.cover.subtype, 'bubble_opaque');
  assert.equal(d.equipment.cover.details.notes, 'noire');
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

test('re-saving the same equipment or adding a photo keeps its date and history', () => {
  const { g, p, owner, store, now } = setup();
  g.setEquipment(owner, p.id, 'robot', { subtype: 'robot', details: { model: 'X', days: [1, 4] } });
  const first = g.currentEquipment(owner, p.id).robot;
  g.setEquipment(owner, p.id, 'robot', { subtype: 'robot', details: { days: [1, 4], model: 'X' } });
  const { id } = g.uploadAttachment(owner, p.id, { mime: 'image/jpeg', base64: Buffer.from([0xff, 0xd8, 0xff, 0]).toString('base64'), kind: 'equipment_photo' });
  g.setEquipment(owner, p.id, 'robot', { subtype: 'robot', details: { model: 'X', days: [1, 4] }, photo_id: id });
  const cur = g.currentEquipment(owner, p.id).robot;
  assert.equal(cur.valid_from, first.valid_from);
  assert.equal(cur.photo_id, id);
  assert.equal(g.listEquipmentHistory(owner, p.id, 'robot').length, 1);
  g.setEquipment(owner, p.id, 'robot', { subtype: 'robot', details: { model: 'Y', days: [1, 4] }, photo_id: id });
  assert.equal(g.listEquipmentHistory(owner, p.id, 'robot').length, 2);
});

test('equipment details are checked per key', () => {
  const { g, p, owner } = setup();
  const set = (details, kind = 'robot', subtype = 'robot') => g.setEquipment(owner, p.id, kind, { subtype, details });
  assert.throws(() => set({ days: 5 }), codeIs('VALIDATION'));
  assert.throws(() => set({ days: [0, 8] }), codeIs('VALIDATION'));
  assert.throws(() => set({ cycle_min: 'x' }), codeIs('VALIDATION'));
  assert.throws(() => set({ evil: 1 }), codeIs('VALIDATION'));
  assert.throws(() => set({ product_id: 'nope' }, 'treatment', 'other'), codeIs('NOT_FOUND'));
  const pid = g.listProducts(owner, p.id)[0].id;
  assert.equal(set({ product_id: pid, container_l: 20 }, 'treatment', 'other').details.container_l, 20);
});

test('dimensions must be a plain object', () => {
  const { g, p, owner } = setup();
  assert.throws(() => g.updatePool(owner, p.id, { dimensions: [1, 2] }), codeIs('VALIDATION'));
});

test('schéma 5 : localisation arrondie, heures creuses, filtration minimale', () => {
  const { g, p, owner } = setup();
  g.updatePool(owner, p.id, { location: { address: 'Lyon, France', latitude: 45.748457, longitude: 4.84671 },
    offpeak: [{ from: '22:30', to: '06:30' }], filtration_min_hours: 3.3 });
  const d = g.getPoolDetails(owner, p.id).pool;
  assert.equal(d.address, 'Lyon, France');
  assert.equal(d.latitude, 45.748);
  assert.equal(d.longitude, 4.847);
  assert.deepEqual([...d.offpeak].map((x) => ({ ...x })), [{ from: '22:30', to: '06:30' }]);
  assert.equal(d.filtration_min_hours, 3.5);
  assert.throws(() => g.updatePool(owner, p.id, { location: { latitude: 91, longitude: 0 } }), codeIs('VALIDATION'));
  assert.throws(() => g.updatePool(owner, p.id, { offpeak: [{ from: '25:00', to: '06:00' }] }), codeIs('VALIDATION'));
  assert.throws(() => g.updatePool(owner, p.id, { offpeak: [1, 2, 3] }), codeIs('VALIDATION'));
  assert.throws(() => g.updatePool(owner, p.id, { filtration_min_hours: 30 }), codeIs('VALIDATION'));
  assert.throws(() => g.updatePool(owner, p.id, { location: { latitude: null, longitude: null } }), codeIs('VALIDATION'));
  assert.throws(() => g.updatePool(owner, p.id, { location: { latitude: '', longitude: 4 } }), codeIs('VALIDATION'));
  assert.throws(() => g.updatePool(owner, p.id, { offpeak: [{ from: '22:00', to: '06:00' }, { from: '05:00', to: '07:00' }] }), codeIs('VALIDATION'));
  g.updatePool(owner, p.id, { offpeak: [{ from: '22:00', to: '06:00' }, { from: '12:00', to: '14:00' }] });
  g.updatePool(owner, p.id, { location: null });
  const e = g.getPoolDetails(owner, p.id).pool;
  assert.equal(e.latitude, null);
  assert.equal(e.address, '');
});
