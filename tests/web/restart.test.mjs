import { test } from 'node:test';
import assert from 'node:assert/strict';
import { restartPlan, progressOf, shockDose } from '../../web/js/restart.js';

const latest = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v, color: 'red' }]));

test('shock dose for 48 m³ depends on the chlorine kind', () => {
  assert.match(shockDose(48, 'chlorine_liquid', 0, []).text, /^3,8 L de Chlore liquide/);
  assert.equal(shockDose(48, 'chlorine_liquid', 0, []).dose.reason, 'restart');
  assert.match(shockDose(48, 'chlorine_tablets', 50, []).text, /20 mg\/L/);
  assert.match(shockDose(48, 'active_oxygen_liquid', 0, []).text, /notice/);
  assert.equal(shockDose(0, 'chlorine_liquid', 0, []), null);
});

test('plan: corrections follow the last analysis, optional steps follow the equipment', () => {
  const eq = { ph_regulation: { subtype: 'dosing_pump' }, heat_pump: { subtype: 'none' }, robot: { subtype: 'robot' }, cover: { subtype: 'bubble_opaque' } };
  const plan = restartPlan({ volume: 48, regime: 'chlorine_liquid', latest: latest({ ph: 7.9, ta: 60, temp: 13, cya: 40 }), products: [], equipment: eq, threshold: 12 });
  const steps = plan.flatMap((p) => p.steps);
  const ids = steps.map((s) => s.id);
  assert.ok(ids.includes('regul') && ids.includes('robot') && !ids.includes('heat_pump'));
  assert.ok(ids.includes('cya'));
  assert.equal(steps.find((s) => s.id === 'ph').action, 'treatment');
  assert.equal(steps.find((s) => s.id === 'ph').prefill.reason, 'restart');
  assert.match(steps.find((s) => s.id === 'stock').text, /À prévoir/);
  assert.match(steps.find((s) => s.id === 'cover').text, /ombre/);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(JSON.stringify(progressOf(plan, ['cover', 'level', 'nope'])), JSON.stringify({ done: 2, total: ids.length }));
});

test('phosphates: no « Dose : 0 » when the advice gives no quantity; unknown treatment points to the notice', () => {
  const plan = restartPlan({ volume: 48, regime: 'chlorine_liquid', latest: latest({ phos: 300 }), products: [] });
  const st = plan.flatMap((p) => p.steps).find((s) => s.id === 'phos');
  assert.doesNotMatch(st.text, /Dose : 0/);
  assert.match(shockDose(48, 'bromine', 0, []).text, /notice/);
});
