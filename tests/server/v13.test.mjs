import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, OWNER, codeIs } from '../helpers/world.mjs';

test('restart guide progress: users may tick steps, readers may not; values are validated', () => {
  const w = world();
  const { g } = w;
  g.touchLogin(w.as(OWNER));
  const p = g.createPool(w.as(OWNER), { name: 'Desjoyaux', volume_m3: 48 });
  g.inviteAccount(w.as(OWNER), 'u@gmail.com');
  g.inviteMember(w.as(OWNER), p.id, 'u@gmail.com', 'user');
  g.inviteAccount(w.as(OWNER), 'r@gmail.com');
  g.inviteMember(w.as(OWNER), p.id, 'r@gmail.com', 'reader');
  const user = w.as('u@gmail.com');
  assert.equal(JSON.stringify(g.getPoolDetails(user, p.id).pool.restart_progress), '{"started":"","done":[]}');
  const r = g.setRestartProgress(user, p.id, { started: '2026-12-14', done: ['cover', 'level', 'cover'] });
  assert.equal(JSON.stringify(r), '{"started":"2026-12-14","done":["cover","level"]}');
  assert.equal(JSON.stringify(g.getPoolDetails(w.as(OWNER), p.id).pool.restart_progress.done), '["cover","level"]');
  assert.throws(() => g.setRestartProgress(w.as('r@gmail.com'), p.id, { done: [] }), codeIs('FORBIDDEN'));
  assert.throws(() => g.setRestartProgress(user, p.id, { done: ['<b>'] }), codeIs('VALIDATION'));
  assert.throws(() => g.setRestartProgress(user, p.id, { started: 'demain', done: [] }), codeIs('VALIDATION'));
  assert.equal(JSON.stringify(g.setRestartProgress(user, p.id, { started: '', done: [] })), '{"started":"","done":[]}');
  // Une étape à la fois : fusion avec l'état enregistré (deux membres en même temps).
  g.setRestartProgress(user, p.id, { step: 'cover', checked: true });
  g.setRestartProgress(w.as(OWNER), p.id, { step: 'level', checked: true });
  const m = g.setRestartProgress(user, p.id, { step: 'cover', checked: false });
  assert.equal(JSON.stringify(m.done), '["level"]');
  assert.equal(m.started, '2026-12-14');
  assert.throws(() => g.setRestartProgress(user, p.id, { step: 'A B', checked: true }), codeIs('VALIDATION'));
  // Entrée en hivernage : le guide repart de zéro pour la saison suivante.
  g.updatePool(w.as(OWNER), p.id, { season_state: 'winter' });
  assert.equal(JSON.stringify(g.getPoolDetails(user, p.id).pool.restart_progress), '{"started":"","done":[]}');
});

test('season report: stats per value, days by worst colour, treatments, maintenance, costs; readers allowed', () => {
  const w = world();
  const { g } = w;
  const owner = w.as(OWNER);
  g.touchLogin(owner);
  const p = g.createPool(owner, { name: 'Desjoyaux', volume_m3: 48 });
  g.addMeasurement(owner, p.id, { source: 'manual', taken_at: '2026-08-11T10:00:00Z', values: { ph: 7.9, temp: 28 } });
  g.addMeasurement(owner, p.id, { source: 'spintouch', taken_at: '2026-08-31T10:00:00Z', values: { ph: 7.3, temp: 26 } });
  g.addMeasurement(owner, p.id, { source: 'manual', taken_at: '2026-08-31T18:00:00Z', values: { ph: 7.2 } });
  const ph = g.listProducts(owner, p.id).find((x) => x.category === 'ph_minus');
  g.addTreatment(owner, p.id, { product_id: ph.id, quantity: 1, unit: 'L', reason: 'catch_up', taken_at: '2026-08-11T11:00:00Z' });
  g.addMaintenance(owner, p.id, { type: 'filter_wash', taken_at: '2026-08-12T10:00:00Z' });
  g.addMaintenance(owner, p.id, { type: 'reagents', taken_at: '2026-08-13T10:00:00Z' });
  const r = g.seasonReport(owner, p.id, { year: 2026 });
  assert.equal(r.measurements, 3);
  const s = r.params.find((x) => x.key === 'ph');
  assert.equal(JSON.stringify([s.n, s.min, s.max, s.avg]), JSON.stringify([3, 7.2, 7.9, 7.47]));
  assert.equal(s.green_pct, 67);
  assert.equal(JSON.stringify(r.days), JSON.stringify({ green: 1, orange: 0, red: 1 }));
  assert.equal(r.treatments.count, 1);
  assert.equal(r.maintenance.by_type.reagents, 1);
  assert.equal(r.sources.spintouch, 1);
  assert.equal(g.seasonReport(owner, p.id, { year: 2025 }).measurements, 0);
  assert.throws(() => g.seasonReport(owner, p.id, { year: 1800 }), codeIs('VALIDATION'));
});
