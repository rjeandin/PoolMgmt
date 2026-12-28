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
  const prod = (cat) => w.g.listProducts(owner, p.id).find((x) => x.category === cat).id;
  return { ...w, p, owner, user: w.as('u@gmail.com'), prod };
}

test('new pools get both unstabilized chlorine products, labelled apart from stabilized ones', () => {
  const { g, p, owner } = setup();
  const list = g.listProducts(owner, p.id);
  const cats = list.map((x) => x.category);
  for (const c of ['chlorine_liquid', 'chlorine_calhypo', 'chlorine_shock', 'chlorine_slow']) assert.ok(cats.includes(c), c);
  assert.match(list.find((x) => x.category === 'chlorine_shock').name, /stabilisé/);
  assert.match(list.find((x) => x.category === 'chlorine_liquid').name, /non stabilisé/);
});

test('stabilizer band follows the chlorine regime (stabilized vs unstabilized)', () => {
  const { g, p, owner } = setup();
  g.setEquipment(owner, p.id, 'treatment', { subtype: 'chlorine_tablets', details: {} });
  const j = (x) => JSON.stringify(x);
  assert.equal(j(g.getPoolDetails(owner, p.id).bands.cya.g), '[30,50]');
  g.setEquipment(owner, p.id, 'treatment', { subtype: 'chlorine_liquid', details: {} });
  const d = g.getPoolDetails(owner, p.id);
  assert.equal(d.regime, 'chlorine_liquid');
  assert.equal(j(d.bands.cya.g), '[0,20]');
  assert.equal(j(d.bands.cya.o), '[0,40]');
});

test('a stabilized product in an unstabilized regime warns about the stabilizer it adds', () => {
  const { g, p, owner, user, prod } = setup();
  g.setEquipment(owner, p.id, 'treatment', { subtype: 'chlorine_liquid', details: {} });
  const r = g.addTreatment(user, p.id, { product_id: prod('chlorine_shock'), quantity: 200, unit: 'g', reason: 'shock' });
  assert.equal(r.saved, false);
  assert.match(r.warnings.join(' '), /stabilisant/);
  const ok = g.addTreatment(user, p.id, { product_id: prod('chlorine_liquid'), quantity: 1, unit: 'L', reason: 'maintenance' });
  assert.equal(ok.saved, true);
});

test('stock: set on a product, decremented by a treatment in a compatible unit, restocked', () => {
  const { g, p, owner, user, prod } = setup();
  const id = prod('ph_minus');
  const base = g.listProducts(owner, p.id).find((x) => x.id === id);
  g.saveProduct(owner, p.id, { ...base, stock_qty: 5, stock_unit: 'L', stock_alert: 2 });
  g.addTreatment(user, p.id, { product_id: id, quantity: 500, unit: 'mL', reason: 'catch_up' });
  let x = g.listProducts(owner, p.id).find((y) => y.id === id);
  assert.equal(Number(x.stock_qty), 4.5);
  g.addTreatment(user, p.id, { product_id: id, quantity: 3, unit: 'galet', reason: 'catch_up' }); // unité incompatible : inchangé
  x = g.listProducts(owner, p.id).find((y) => y.id === id);
  assert.equal(Number(x.stock_qty), 4.5);
  g.restockProduct(user, p.id, { id, quantity: 5, unit: 'L' });
  x = g.listProducts(owner, p.id).find((y) => y.id === id);
  assert.equal(Number(x.stock_qty), 9.5);
  g.addTreatment(user, p.id, { product_id: id, quantity: 20, unit: 'L', reason: 'catch_up' });
  assert.equal(Number(g.listProducts(owner, p.id).find((y) => y.id === id).stock_qty), 0); // jamais négatif
});

test('stock validation and roles', () => {
  const { g, p, owner, user, prod, as } = setup();
  const base = g.listProducts(owner, p.id).find((x) => x.category === 'ph_plus');
  assert.throws(() => g.saveProduct(owner, p.id, { ...base, stock_qty: -1, stock_unit: 'kg' }), codeIs('VALIDATION'));
  assert.throws(() => g.saveProduct(owner, p.id, { ...base, stock_qty: 1, stock_unit: 'barrel' }), codeIs('VALIDATION'));
  assert.throws(() => g.restockProduct(user, p.id, { id: prod('ph_plus'), quantity: 0, unit: 'kg' }), codeIs('VALIDATION'));
  assert.throws(() => g.restockProduct(user, p.id, { id: 'nope', quantity: 1, unit: 'kg' }), codeIs('NOT_FOUND'));
});

test('cover and shelter state come from the last journal entry', () => {
  const { g, p, owner, user, clock } = setup();
  g.setEquipment(owner, p.id, 'cover', { subtype: 'bubble_opaque', details: { model: 'GeoBubble EnergyGuard', color: 'noire', thickness_um: 500, heat_gain_c: 7, evaporation_pct: 90 } });
  g.setEquipment(owner, p.id, 'shelter', { subtype: 'high', details: {} });
  let d = g.getPoolDetails(owner, p.id);
  assert.equal(d.equipment.cover.details.heat_gain_c, 7);
  assert.equal(d.cover_state, null);
  g.addMaintenance(user, p.id, { type: 'cover_on', taken_at: '2026-12-14T09:00:00Z' });
  g.addMaintenance(user, p.id, { type: 'shelter_close', taken_at: '2026-12-14T09:05:00Z' });
  d = g.getPoolDetails(owner, p.id);
  assert.equal(d.cover_state.on, true);
  assert.equal(d.shelter_state.open, false);
  g.addMaintenance(user, p.id, { type: 'cover_off', taken_at: '2026-12-14T09:30:00Z' });
  assert.equal(g.getPoolDetails(owner, p.id).cover_state.on, false);
  assert.throws(() => g.setEquipment(owner, p.id, 'cover', { subtype: 'bubble', details: { heat_gain_c: 99 } }), codeIs('VALIDATION'));
});

test('migration 8 adds stock columns and only the missing chlorine products to a v7 store', () => {
  const w = world();
  const { g, store } = w;
  const ctx = { backup: () => {}, now: () => new Date('2026-12-14T10:00:00Z'), uuid: () => g.uuid(), actor: 'system' };
  const s = new g.MemoryStore();
  s.ensureTable('_meta', g.TABLES._meta);
  g.MIGRATIONS.slice(0, 7).forEach((m) => m.run(s, ctx));
  s.setMeta('schema_version', '7');
  s.insert('pools', { id: 'p1', name: 'Ancienne', volume_m3: 48, deleted: false });
  s.insert('products', { id: 'x1', pool_id: 'p1', category: 'chlorine_shock', form: 'powder', name: 'Mon dichlore', deleted: false });
  assert.equal(JSON.stringify([...g.migrate(s, ctx).ran]), '[8,9,10,11,12,13,14]');
  const cats = s.select('products', (p) => p.pool_id === 'p1').map((p) => p.category);
  assert.equal(cats.filter((c) => c === 'chlorine_shock').length, 1);
  // Un produit supprimé par l'admin (pH+ ici, absent du magasin v7) ne revient pas : seuls les deux chlores nouveaux sont ajoutés.
  assert.equal(cats.includes('ph_plus'), false);
  assert.equal(cats.length, 3);
  assert.ok(cats.includes('chlorine_liquid') && cats.includes('chlorine_calhypo'));
  assert.ok(s.tables.products.columns.includes('stock_alert'));
  assert.equal(store.getMeta('schema_version'), '14');
});

test('pool details give the date of the last shock treatment', () => {
  const { g, p, owner, user, prod } = setup();
  assert.equal(g.getPoolDetails(owner, p.id).last_shock_at, '');
  g.addTreatment(user, p.id, { product_id: prod('chlorine_liquid'), quantity: 2, unit: 'L', reason: 'shock', taken_at: '2026-12-10T19:00:00Z' });
  assert.equal(g.getPoolDetails(owner, p.id).last_shock_at, '2026-12-10T19:00:00.000Z');
});

test('editing a product without touching its stock keeps the stock decremented meanwhile', () => {
  const { g, p, owner, user, prod } = setup();
  const id = prod('chlorine_liquid');
  const before = g.listProducts(owner, p.id).find((x) => x.id === id);
  g.saveProduct(owner, p.id, { ...before, stock_qty: 10, stock_unit: 'L', stock_alert: 2 });
  g.addTreatment(user, p.id, { product_id: id, quantity: 3, unit: 'L', reason: 'maintenance' });
  // Formulaire ouvert avant le traitement : renommage seul, la page n'envoie pas stock_qty.
  const form = { id, name: 'Javel 12,5 %', category: 'chlorine_liquid', form: 'liquid', stock_unit: 'L', stock_alert: 2 };
  g.saveProduct(owner, p.id, form);
  const after = g.listProducts(owner, p.id).find((x) => x.id === id);
  assert.equal(after.name, 'Javel 12,5 %');
  assert.equal(Number(after.stock_qty), 7);
  // Une quantité envoyée explicitement remplace le stock.
  g.saveProduct(owner, p.id, { ...form, stock_qty: 20 });
  assert.equal(Number(g.listProducts(owner, p.id).find((x) => x.id === id).stock_qty), 20);
});
