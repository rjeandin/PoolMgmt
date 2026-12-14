import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, OWNER, codeIs } from '../helpers/world.mjs';

function setup() {
  const w = world('2026-06-15T10:00:00Z');
  const owner = w.as(OWNER);
  w.g.touchLogin(owner);
  const p = w.g.createPool(owner, { name: 'A', volume_m3: 48 });
  w.g.inviteAccount(owner, 'u@gmail.com');
  w.g.inviteMember(owner, p.id, 'u@gmail.com', 'user');
  w.g.inviteAccount(owner, 'r@gmail.com');
  w.g.inviteMember(owner, p.id, 'r@gmail.com', 'reader');
  const prod = (cat) => w.g.listProducts(owner, p.id).find((x) => x.category === cat).id;
  return { ...w, owner, p, u: w.as('u@gmail.com'), r: w.as('r@gmail.com'), prod };
}

test('a treatment is recorded with product name, quantity and reason', () => {
  const { g, u, p, prod } = setup();
  const res = g.addTreatment(u, p.id, { product_id: prod('ph_minus'), quantity: '0,5', unit: 'L', reason: 'catch_up', note: 'pH 7,9', taken_at: '2026-06-14T09:00:00Z' });
  assert.equal(res.saved, true);
  const j = g.listJournal(u, p.id, { from: '2026-06-01T00:00:00Z' });
  assert.equal(j.treatments.length, 1);
  assert.equal(j.treatments[0].product_name, 'pH− liquide');
  assert.equal(j.treatments[0].quantity, 0.5);
  assert.equal(j.treatments[0].done_at, '2026-06-14T09:00:00.000Z');
});

test('invalid treatments and readers are refused', () => {
  const { g, u, r, p, prod } = setup();
  assert.throws(() => g.addTreatment(u, p.id, { product_id: 'nope', quantity: 1, unit: 'L', reason: 'maintenance' }), codeIs('NOT_FOUND'));
  assert.throws(() => g.addTreatment(u, p.id, { product_id: prod('ph_minus'), quantity: 0, unit: 'L', reason: 'maintenance' }), codeIs('VALIDATION'));
  assert.throws(() => g.addTreatment(u, p.id, { product_id: prod('ph_minus'), quantity: 1, unit: 'barrel', reason: 'maintenance' }), codeIs('VALIDATION'));
  assert.throws(() => g.addTreatment(r, p.id, { product_id: prod('ph_minus'), quantity: 1, unit: 'L', reason: 'maintenance' }), codeIs('FORBIDDEN'));
});

test('chlorine after active oxygen warns and needs confirmation', () => {
  const { g, owner, u, p, prod, clock } = setup();
  g.addTreatment(u, p.id, { product_id: prod('active_oxygen'), quantity: 1, unit: 'L', reason: 'maintenance' });
  clock.t = new Date('2026-06-17T10:00:00Z');
  const first = g.addTreatment(u, p.id, { product_id: prod('chlorine_shock'), quantity: 200, unit: 'g', reason: 'shock' });
  assert.equal(first.saved, false);
  assert.match(first.warnings[0], /oxygène actif/);
  assert.equal(g.listJournal(u, p.id, {}).treatments.length, 1);
  const second = g.addTreatment(u, p.id, { product_id: prod('chlorine_shock'), quantity: 200, unit: 'g', reason: 'shock', confirm: true });
  assert.equal(second.saved, true);
  g.setEquipment(owner, p.id, 'treatment', { subtype: 'chlorine_tablets', details: {} });
  clock.t = new Date('2026-07-30T10:00:00Z');
  assert.equal(g.addTreatment(u, p.id, { product_id: prod('active_oxygen'), quantity: 1, unit: 'L', reason: 'maintenance' }).saved, false);
});

test('pH minus then pH plus within 24 h warns', () => {
  const { g, u, p, prod } = setup();
  g.addTreatment(u, p.id, { product_id: prod('ph_minus'), quantity: 1, unit: 'L', reason: 'catch_up' });
  const r = g.addTreatment(u, p.id, { product_id: prod('ph_plus'), quantity: 100, unit: 'g', reason: 'catch_up' });
  assert.equal(r.saved, false);
  assert.match(r.warnings[0], /pH/);
});

test('observations J+1 / J+2 are added later', () => {
  const { g, u, p, prod } = setup();
  const { treatment } = g.addTreatment(u, p.id, { product_id: prod('algaecide'), quantity: 0.25, unit: 'L', reason: 'preventive' });
  g.setTreatmentObservation(u, p.id, treatment.id, treatment.done_at, { obs_d1: 'eau plus claire', obs_d2: '' });
  assert.equal(g.listJournal(u, p.id, {}).treatments[0].obs_d1, 'eau plus claire');
});

test('maintenance entries; deletion by author within 24 h or admin', () => {
  const { g, u, owner, p, clock } = setup();
  const m = g.addMaintenance(u, p.id, { type: 'filter_wash', note: '' });
  assert.throws(() => g.addMaintenance(u, p.id, { type: 'dance' }), codeIs('VALIDATION'));
  clock.t = new Date('2026-06-17T10:00:00Z');
  assert.throws(() => g.deleteEntry(u, p.id, 'maintenance', m.id, m.done_at), codeIs('FORBIDDEN'));
  g.deleteEntry(owner, p.id, 'maintenance', m.id, m.done_at);
  assert.equal(g.listJournal(u, p.id, { from: '2026-06-01T00:00:00Z' }).maintenance.length, 0);
  assert.throws(() => g.deleteEntry(owner, p.id, 'accounts', m.id, m.done_at), codeIs('VALIDATION'));
});

test('an old partition without journal tables is read, then upgraded on the next write', () => {
  const w = setup();
  const { g, u, p, store, sheets } = w;
  g.addMeasurement(u, p.id, { source: 'manual', values: { ph: 7.2 } });
  const part = store.select('partitions')[0];
  store.update('partitions', part.id, { schema: 1 });
  const ps = sheets.get(part.spreadsheet_id).store;
  delete ps.tables.treatments;
  delete ps.tables.maintenance;
  const fresh = () => w.as('u@gmail.com');
  const j = g.listJournal(fresh(), p.id, {});
  assert.equal(j.measurements.length, 1);
  assert.equal(j.treatments.length, 0);
  g.addMaintenance(fresh(), p.id, { type: 'brush' });
  assert.equal(g.listJournal(fresh(), p.id, {}).maintenance.length, 1);
});
