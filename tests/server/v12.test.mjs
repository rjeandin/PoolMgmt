import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, OWNER, codeIs } from '../helpers/world.mjs';

function setup() {
  const w = world();
  w.g.touchLogin(w.as(OWNER));
  const p = w.g.createPool(w.as(OWNER), { name: 'Desjoyaux', volume_m3: 48 });
  w.g.inviteAccount(w.as(OWNER), 'u@gmail.com');
  w.g.inviteMember(w.as(OWNER), p.id, 'u@gmail.com', 'user');
  const owner = w.as(OWNER);
  const user = w.as('u@gmail.com');
  const prod = (cat, form) => w.g.listProducts(owner, p.id).find((x) => x.category === cat && (!form || x.form === form)).id;
  return { ...w, p, owner, user, prod };
}

test('import: rows are validated, duplicates skipped, latest values recomputed; admin only', () => {
  const { g, p, owner, user } = setup();
  const rows = [
    { line: 2, taken_at: '2026-08-11T09:00:00Z', values: { ph: 7.9, tc: 2.1, fc: 0.99, th: 900, phos: 3705 } },
    { line: 3, taken_at: '2026-08-31T09:00:00Z', values: { ph: '7,4', ta: 72, th: 441 } },
    { line: 4, taken_at: '2026-08-31T09:00:30Z', values: { ph: 7.4 } },
    { line: 5, taken_at: '2026-09-01T09:00:00Z', values: { ph: 22 } },
    { line: 6, taken_at: '2099-01-01T09:00:00Z', values: { ph: 7 } },
    { line: 7, values: { ph: 7 } },
  ];
  assert.throws(() => g.importMeasurements(user, p.id, { source: 'spintouch', rows }), codeIs('FORBIDDEN'));
  const r = g.importMeasurements(owner, p.id, { source: 'spintouch', rows });
  assert.equal(r.imported, 2);
  assert.equal(r.duplicates, 1);
  assert.equal(JSON.stringify(r.errors.map((e) => e.line)), '[5,6,7]');
  const d = g.getPoolDetails(owner, p.id);
  assert.equal(d.latest.ph.value, 7.4);
  assert.equal(d.latest.phos.value, 3705);
  assert.ok(Math.abs(d.latest.cc.value - 1.11) < 0.01);
  // Ré-importer le même fichier n'ajoute rien.
  const again = g.importMeasurements(owner, p.id, { source: 'spintouch', rows: rows.slice(0, 2) });
  assert.equal(again.imported, 0);
  assert.equal(again.duplicates, 2);
  assert.equal(g.listMeasurements(owner, p.id, { from: '2026-08-01T00:00:00Z', to: '2026-09-30T00:00:00Z' }).length, 2);
  assert.throws(() => g.importMeasurements(owner, p.id, { source: 'x', rows }), codeIs('VALIDATION'));
  assert.throws(() => g.importMeasurements(owner, p.id, { source: 'manual', rows: [] }), codeIs('VALIDATION'));
});

test('follow-up: value before and after each treatment, status, and observed pH− effect', () => {
  const { g, p, owner, user, prod } = setup();
  const ph = prod('ph_minus', 'liquid');
  const m = (at, values) => g.addMeasurement(user, p.id, { source: 'manual', taken_at: at, values });
  // Trois corrections passées : 1 L de pH− fait baisser de 0,2 sur 48 m³.
  for (const day of ['2026-11-01', '2026-11-10', '2026-11-20']) {
    m(`${day}T08:00:00Z`, { ph: 7.8 });
    g.addTreatment(user, p.id, { product_id: ph, quantity: 1, unit: 'L', reason: 'catch_up', taken_at: `${day}T09:00:00Z` });
    m(`${day}T20:00:00Z`, { ph: 7.6 });
  }
  // Correction d'hier soir sans mesure après : à remesurer.
  m('2026-12-13T17:00:00Z', { ph: 7.9 });
  g.addTreatment(user, p.id, { product_id: ph, quantity: 1500, unit: 'mL', reason: 'catch_up', taken_at: '2026-12-13T18:00:00Z' });
  const f = g.treatmentFollowUp(owner, p.id);
  assert.equal(f.recent.length, 1);
  assert.equal(f.recent[0].status, 'due');
  assert.equal(f.recent[0].param, 'ph');
  assert.equal(f.recent[0].before.value, 7.9);
  assert.equal(f.recent[0].after, null);
  // 1000 mL / (48/10) / (0,2/0,1) ≈ 104 mL pour 10 m³ et 0,1 de pH.
  assert.equal(f.effects.ph_minus_liquid.n, 3);
  assert.ok(Math.abs(f.effects.ph_minus_liquid.per10m3 - 104.2) < 0.2, String(f.effects.ph_minus_liquid.per10m3));
  m('2026-12-14T08:00:00Z', { ph: 7.5 });
  const f2 = g.treatmentFollowUp(owner, p.id);
  assert.equal(f2.recent[0].status, 'done');
  assert.equal(f2.recent[0].after.value, 7.5);
});

test('consumption: quantities per month in the stock unit, cost from the price paid, electricity estimate', () => {
  const { g, p, owner, user, prod } = setup();
  const cl = prod('chlorine_liquid');
  g.restockProduct(user, p.id, { id: cl, quantity: 20, unit: 'L', price: 30 }); // 1,50 €/L
  g.addTreatment(user, p.id, { product_id: cl, quantity: 2, unit: 'L', reason: 'maintenance', taken_at: '2026-11-05T19:00:00Z' });
  g.addTreatment(user, p.id, { product_id: cl, quantity: 500, unit: 'mL', reason: 'maintenance', taken_at: '2026-12-05T19:00:00Z' });
  g.addTreatment(user, p.id, { product_id: prod('ph_plus'), quantity: 300, unit: 'g', reason: 'catch_up', taken_at: '2026-12-06T19:00:00Z' });
  g.updatePool(owner, p.id, { pump_power_w: 750, kwh_price: '0,25', filtration_min_hours: 6 });
  const c = g.consumption(owner, p.id, { year: 2026 });
  assert.equal(JSON.stringify(c.months.map((m) => m.month)), '["2026-11","2026-12"]');
  const total = c.totals.find((t) => t.product_id === cl);
  assert.equal(total.qty, 2.5);
  assert.equal(total.unit, 'L');
  assert.equal(total.cost, 3.75);
  assert.equal(c.unpriced, 1);
  assert.equal(c.total_cost, 3.75);
  assert.equal(JSON.stringify(c.electricity), JSON.stringify({ hours_per_day: 6, kwh_per_month: 135, cost_per_month: 33.75 }));
  // Prix de référence saisi dans la fiche produit (€ par kg).
  g.saveProduct(owner, p.id, { ...g.listProducts(owner, p.id).find((x) => x.category === 'ph_plus'), price_ref: '4' });
  assert.equal(g.consumption(owner, p.id, { year: 2026 }).unpriced, 0);
  assert.throws(() => g.restockProduct(user, p.id, { id: cl, quantity: 1, unit: 'L', price: -2 }), codeIs('VALIDATION'));
  assert.throws(() => g.updatePool(owner, p.id, { pump_power_w: 99999 }), codeIs('VALIDATION'));
});

test('migration 9 adds price and pump columns', () => {
  const { g, store } = setup();
  assert.ok(store.tables.products.columns.includes('unit_price'));
  assert.ok(store.tables.pools.columns.includes('kwh_price'));
  assert.equal(store.getMeta('schema_version'), '12');
});

test('pump power and kWh price come back in the pool details; price per galet is stored per unit', () => {
  const { g, p, owner, prod } = setup();
  g.updatePool(owner, p.id, { pump_power_w: 750, kwh_price: '0,25' });
  const d = g.getPoolDetails(owner, p.id).pool;
  assert.equal(d.pump_power_w, 750);
  assert.equal(d.kwh_price, 0.25);
  const slow = g.listProducts(owner, p.id).find((x) => x.category === 'chlorine_slow');
  g.saveProduct(owner, p.id, { ...slow, stock_qty: 10, stock_unit: 'galet', price_ref: '1,2' });
  assert.equal(Number(g.listProducts(owner, p.id).find((x) => x.id === slow.id).unit_price), 1.2);
  const cl = prod('chlorine_liquid');
  g.saveProduct(owner, p.id, { ...g.listProducts(owner, p.id).find((x) => x.id === cl), stock_qty: 5, stock_unit: 'L', price_ref: '1,5' });
  assert.equal(Number(g.listProducts(owner, p.id).find((x) => x.id === cl).unit_price), 0.0015);
});
