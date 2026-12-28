import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeAdvice, continuousReason, niceQuantity } from '../../web/js/advice.js';

const products = [
  { id: 'p1', category: 'ph_minus', form: 'liquid', name: 'pH− liquide' },
  { id: 'p2', category: 'ph_plus', form: 'powder', name: 'pH+' },
  { id: 'p3', category: 'chlorine_shock', form: 'powder', name: 'Dichlore' },
  { id: 'p4', category: 'alkalinity_plus', form: 'powder', name: 'TAC+' },
  { id: 'p5', category: 'phosphate_remover', form: 'liquid', name: 'Phos-Out' },
];
const now = Date.parse('2026-08-11T10:00:00Z');
const L = (o) => Object.fromEntries(Object.entries(o).map(([k, [value, color]]) => [k, { value, color, taken_at: '2026-08-11T08:00:00Z' }]));
const base = { volume: 48, products, regime: 'chlorine_slow', season: 'in_service', now, bands: { fc: { g: [1.5, 3], o: [1, 5] } } };

test('pH 7,9 sur 48 m³ : pH− liquide, dose plafonnée à 0,4 et fractionnement', () => {
  const a = computeAdvice({ ...base, latest: L({ ph: [7.9, 'red'] }) });
  const ph = a.find((x) => x.param === 'ph');
  assert.equal(ph.level, 'red');
  assert.equal(ph.dose.product_id, 'p1');
  // 100 mL × 4,8 × 4 = 1920 mL → 1,9 L
  assert.deepEqual([ph.dose.quantity, ph.dose.unit], [1.9, 'L']);
  assert.match(ph.text, /remesurez/);
  assert.equal(a[0].param, 'ph', 'les rouges en premier');
});

test('pH bas : pH+ en grammes', () => {
  const ph = computeAdvice({ ...base, latest: L({ ph: [6.9, 'orange'] }) }).find((x) => x.param === 'ph');
  assert.equal(ph.level, 'orange');
  assert.deepEqual([ph.dose.product_id, ph.dose.quantity, ph.dose.unit], ['p2', 1.4, 'kg']);
});

test('chlore bas et chloramines → doses et filtration continue', () => {
  const a = computeAdvice({ ...base, latest: L({ fc: [0.5, 'red'], cc: [1.11, 'red'] }) });
  const fc = a.find((x) => x.param === 'fc');
  assert.equal(fc.dose.product_id, 'p3');
  const cc = a.find((x) => x.param === 'cc');
  assert.equal(cc.dose.reason, 'shock');
  assert.match(continuousReason(a), /Chlore libre trop bas/);
});

test("oxygène actif : pas de conseil sur le chlore libre", () => {
  const a = computeAdvice({ ...base, regime: 'active_oxygen_liquid', latest: L({ fc: [0, null] }) });
  assert.ok(!a.some((x) => x.param === 'fc'));
});

test('phosphates 3705 ppb → rouge, anti-phosphates, mise en garde phosphonates', () => {
  const p = computeAdvice({ ...base, latest: L({ phos: [3705, 'red'] }) }).find((x) => x.param === 'phos');
  assert.equal(p.level, 'red');
  assert.equal(p.dose.product_id, 'p5');
  assert.match(p.text, /phosphonates/);
});

test('TAC bas : dose de TAC+ vers 100 ppm', () => {
  const t = computeAdvice({ ...base, latest: L({ ta: [72, 'orange'] }) }).find((x) => x.param === 'ta');
  // 17 × 48 × 2,8 = 2284,8 g → 2,3 kg
  assert.deepEqual([t.dose.quantity, t.dose.unit], [2.3, 'kg']);
});

test('chaleur et orage prévus', () => {
  const days = [{ tmax: 32, tmin: 18, code: 2, rain: 0 }, { tmax: 29, tmin: 19, code: 95, rain: 12 }];
  const a = computeAdvice({ ...base, latest: L({ ph: [7.2, 'green'], phos: [300, 'orange'] }), days });
  const w = a.filter((x) => x.param === 'weather');
  assert.equal(w.length, 2);
  assert.match(w[0].text, /risque d'algues est fort/);
});

test('mesure ancienne, volume inconnu, hivernage', () => {
  const old = { ph: { value: 7.2, color: 'green', taken_at: '2026-07-01T00:00:00Z' } };
  assert.ok(computeAdvice({ ...base, latest: old }).some((x) => x.param === 'measure'));
  assert.ok(computeAdvice({ ...base, volume: 0, latest: {} }).some((x) => x.param === 'volume'));
  const w = computeAdvice({ ...base, season: 'winter', latest: L({ ph: [7.6, 'orange'], phos: [300, 'orange'] }) });
  assert.ok(!w.some((x) => x.param === 'ph'), "en hivernage, l'orange du pH n'est pas signalé");
  assert.ok(w.some((x) => x.param === 'phos'));
  assert.ok(w.some((x) => x.param === 'season'));
});

test('niceQuantity', () => {
  assert.deepEqual(niceQuantity(237, 'mL'), { quantity: 250, unit: 'mL' });
  assert.deepEqual(niceQuantity(1920, 'mL'), { quantity: 1.9, unit: 'L' });
  assert.deepEqual(niceQuantity(3, 'g'), { quantity: 3, unit: 'g' });
});

test('pH− poudre seule : dose en poudre ; plage de chlore sans maximum orange : pas de fausse alerte', () => {
  const powder = [{ id: 'q1', category: 'ph_minus', form: 'powder', name: 'pH− poudre' }];
  const ph = computeAdvice({ ...base, products: powder, latest: L({ ph: [7.8, 'red'] }) }).find((x) => x.param === 'ph');
  // 150 g × 4,8 × 4 = 2880 g → 2,9 kg
  assert.deepEqual([ph.dose.product_id, ph.dose.quantity, ph.dose.unit], ['q1', 2.9, 'kg']);
  const bands = { fc: { g: [1, 3], o: [null, null] } };
  assert.ok(!computeAdvice({ ...base, bands, latest: L({ fc: [2, 'green'] }) }).some((x) => x.param === 'fc'));
  const fc = computeAdvice({ ...base, bands: { fc: { g: [1.5, null], o: [1, null] } }, latest: L({ fc: [0.5, 'red'] }) }).find((x) => x.param === 'fc');
  // 1,8 × 48 × (1,5 − 0,5) = 86,4 g → 90 g (arrondi à 10 g)
  assert.deepEqual([fc.dose.quantity, fc.dose.unit], [90, 'g']);
});

test('hivernage actif : mêmes règles qu\'en hivernage passif', () => {
  const w = computeAdvice({ ...base, season: 'winter_active', latest: L({ ph: [7.6, 'orange'] }) });
  assert.ok(!w.some((x) => x.param === 'ph'));
});

test('review: heat advice suggests unstabilized chlorine for an unstabilized regime', () => {
  const days = [{ tmax: 32, tmin: 18, code: 2, rain: 0 }];
  const prods = [...products, { id: 'p6', category: 'chlorine_liquid', form: 'liquid', name: 'Chlore liquide' }];
  const w = computeAdvice({ ...base, products: prods, regime: 'chlorine_liquid', latest: L({ ph: [7.2, 'green'] }), days }).find((x) => x.param === 'weather');
  assert.equal(w.dose.category, 'chlorine_liquid');
  assert.equal(w.dose.product_id, 'p6');
  assert.equal(w.dose.unit, 'L');
});

test('v1.2: pH− dose follows the effect observed on this pool, bounded, after 3 corrections', () => {
  const latest = L({ ph: [7.6, 'orange'] });
  const plain = computeAdvice({ ...base, latest }).find((x) => x.param === 'ph');
  // Observé : il faut 130 mL pour 10 m³ et 0,1 (référence 100) → dose ×1,3.
  const tuned = computeAdvice({ ...base, latest, effects: { ph_minus_liquid: { n: 3, per10m3: 130 } } }).find((x) => x.param === 'ph');
  assert.ok(Math.abs(tuned.dose.quantity / plain.dose.quantity - 1.3) < 0.08, `${tuned.dose.quantity} vs ${plain.dose.quantity}`);
  assert.match(tuned.text, /3 dernières corrections/);
  // Borné à ×1,5 ; ignoré avec moins de 3 observations.
  const capped = computeAdvice({ ...base, latest, effects: { ph_minus_liquid: { n: 5, per10m3: 400 } } }).find((x) => x.param === 'ph');
  assert.ok(capped.dose.quantity / plain.dose.quantity <= 1.55);
  const few = computeAdvice({ ...base, latest, effects: { ph_minus_liquid: { n: 2, per10m3: 130 } } }).find((x) => x.param === 'ph');
  assert.equal(few.dose.quantity, plain.dose.quantity);
});

test('« <20 » de stabilisant en chlore stabilisé : conseil « stabilisant bas »', async () => {
  const { computeAdvice } = await import('../../web/js/advice.js');
  const a = computeAdvice({ latest: { cya: { value: 20, qualifier: '<', color: 'orange' } }, bands: { cya: { g: [20, 50], o: [10, 75] } }, regime: 'chlorine_tablets', volume: 48, products: [], days: null, season: 'in_service' });
  assert.ok(a.some((x) => /Stabilisant bas \(<20/.test(x.title)));
});
