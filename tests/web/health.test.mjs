import { test } from 'node:test';
import assert from 'node:assert/strict';
import { taylor, taylorGeometry, balanceAdvice, chlorineEfficiency, algaeRisk, healthScore, waterLook, worstColor, sparkPath, trend, chlorineKind } from '../../web/js/health.js';

test('taylor: balanced water, Langelier near 0', () => {
  const t = taylor({ ph: 7.4, ta: 100, ch: 300, temp: 26, cya: 0 });
  assert.equal(t.verdict, 'balanced');
  assert.ok(Math.abs(t.lsi) <= 0.3);
  assert.equal(t.hardnessKind, 'ch');
});

test('taylor: soft water with low TAC is aggressive; hard water at high pH scales', () => {
  assert.equal(taylor({ ph: 7.0, ta: 40, ch: 80, temp: 20 }).verdict, 'aggressive');
  assert.equal(taylor({ ph: 7.9, ta: 150, th: 900, temp: 28 }).verdict, 'scaling');
});

test('taylor: falls back to total hardness, assumes 25 °C, corrects TAC for stabilizer', () => {
  const t = taylor({ ph: 7.4, ta: 90, th: 450, cya: 30 });
  assert.equal(t.hardnessKind, 'th');
  assert.equal(t.tempAssumed, true);
  assert.equal(t.alk, 80);
  assert.equal(taylor({ ph: 7.4, ch: 300 }), null);
});

test('taylor geometry: the TAC–hardness line crosses the middle scale at the equilibrium pH', () => {
  const t = taylor({ ph: 7.3, ta: 120, ch: 400, temp: 27 });
  const g = taylorGeometry(t);
  const mid = (g.yTA(t.alk) + g.yH(t.hardness)) / 2;
  assert.ok(Math.abs(mid - g.yPH(t.phEq)) < 0.5, `${mid} vs ${g.yPH(t.phEq)}`);
});

test('balance advice suggests the pH direction', () => {
  assert.match(balanceAdvice(taylor({ ph: 7.0, ta: 40, ch: 80, temp: 20 })), /Remonter/);
  assert.match(balanceAdvice(taylor({ ph: 7.9, ta: 150, th: 900, temp: 28 })), /Baisser/);
});

test('chlorine efficiency: FC/CYA ratio and stabilizer note depend on the chlorine kind', () => {
  const s = chlorineEfficiency({ fc: 2, cya: 40, cc: 0.1, orp: 700 }, 'chlorine_tablets');
  assert.equal(s.kind, 'stabilized');
  assert.equal(s.ratio, 5);
  assert.equal(s.ratioLevel, 'warn');
  assert.equal(s.cyaNote, 'ok');
  const u = chlorineEfficiency({ fc: 2, cya: 40 }, 'chlorine_liquid');
  assert.equal(u.kind, 'unstabilized');
  assert.equal(u.cyaNote, 'warn');
  assert.equal(chlorineEfficiency({}, 'active_oxygen_liquid').relevant, false);
  assert.equal(chlorineKind('chlorine_dosing'), 'unstabilized');
});

test('algae risk: high with low chlorine, phosphates, heat and a closed shelter; a black cover lowers it', () => {
  const base = { values: { fc: 0.2, phos: 1200, temp: 29 }, bands: { fc: { g: [1, 3] } }, regime: 'chlorine_liquid',
    days: [{ tmax: 31, uv: 8 }, { tmax: 30, uv: 7 }], filtration: { needed: 14, planned: 8 }, daysSinceShock: 30,
    shelter: { present: true, closed: true }, cover: { on: false, opaque: true } };
  const r = algaeRisk(base);
  assert.equal(r.level, 'high');
  assert.ok(r.actions.some((a) => /abri/.test(a)));
  assert.ok(r.actions.some((a) => /bâche/.test(a)));
  const covered = algaeRisk({ ...base, cover: { on: true, opaque: true } });
  assert.ok(covered.score < r.score);
  const ok = algaeRisk({ values: { fc: 2, phos: 50, temp: 22 }, bands: { fc: { g: [1, 3] } }, regime: 'chlorine_liquid', days: [], daysSinceShock: 5 });
  assert.equal(ok.level, 'low');
});

test('health score weights the parts and ignores unknown ones', () => {
  const g = { color: 'green' };
  const s = healthScore({ ph: g, fc: g, ta: g, turb: g });
  assert.equal(s.score, 100);
  assert.equal(s.level, 'ok');
  assert.equal(healthScore({}).score, null);
  const bad = healthScore({ ph: { color: 'red' }, fc: { color: 'red' } }, { risk: { score: 60 } });
  assert.equal(bad.level, 'bad');
  assert.equal(waterLook(bad.score, { level: 'high' }), 'green');
  assert.equal(waterLook(90, null), 'clear');
});

test('calendar, sparkline and trend helpers', () => {
  assert.equal(worstColor(['green', 'orange']), 'orange');
  assert.equal(worstColor([]), null);
  assert.equal(sparkPath([{ t: 0, v: 1 }]), '');
  assert.match(sparkPath([{ t: 0, v: 1 }, { t: 1, v: 2 }]), /^M[\d.]+,[\d.]+ L/);
  assert.equal(trend([{ t: 0, v: 7.2 }, { t: 1, v: 7.6 }]), 1);
  assert.equal(trend([{ t: 0, v: 7.2 }, { t: 1, v: 7.21 }]), 0);
});

import { computeAdvice } from '../../web/js/advice.js';
const PRODUCTS = [
  { id: 'liq', category: 'chlorine_liquid', name: 'Chlore liquide', form: 'liquid' },
  { id: 'cal', category: 'chlorine_calhypo', name: 'Hypochlorite', form: 'powder' },
  { id: 'di', category: 'chlorine_shock', name: 'Dichlore', form: 'powder' },
];
const L = (o) => Object.fromEntries(Object.entries(o).map(([k, [value, color]]) => [k, { value, color }]));

test('advice doses unstabilized chlorine for an unstabilized regime, dichlore for a stabilized one', () => {
  const bands = { fc: { g: [1, 3], o: [0.5, 10] } };
  const u = computeAdvice({ latest: L({ fc: [0.3, 'red'] }), bands, regime: 'chlorine_liquid', volume: 48, products: PRODUCTS });
  const fu = u.find((a) => a.param === 'fc');
  assert.equal(fu.dose.category, 'chlorine_liquid');
  assert.equal(fu.dose.unit, 'mL');
  const s = computeAdvice({ latest: L({ fc: [0.3, 'red'] }), bands, regime: 'chlorine_tablets', volume: 48, products: PRODUCTS });
  assert.equal(s.find((a) => a.param === 'fc').dose.category, 'chlorine_shock');
  const shock = computeAdvice({ latest: L({ cc: [0.6, 'red'], fc: [1, 'green'] }), bands, regime: 'chlorine_liquid', volume: 48, products: PRODUCTS });
  assert.equal(shock.find((a) => a.param === 'cc').dose.category, 'chlorine_calhypo');
});

test('advice: stabilizer above 20 ppm in an unstabilized regime asks for a dilution with the volume', () => {
  const a = computeAdvice({ latest: L({ cya: [40, 'orange'] }), bands: { cya: { g: [0, 20], o: [0, 40] } }, regime: 'chlorine_liquid', volume: 48, products: PRODUCTS });
  const c = a.find((x) => x.param === 'cya');
  assert.match(c.text, /50 %/);
  assert.match(c.text, /24 m³/);
  const none = computeAdvice({ latest: L({ cya: [5, 'green'] }), bands: {}, regime: 'chlorine_liquid', volume: 48, products: PRODUCTS });
  assert.equal(none.find((x) => x.param === 'cya'), undefined);
});

test('review: zero calcium hardness falls back to TH; salt moves the ruler like the diamond', () => {
  const t = taylor({ ta: 100, ch: 0, th: 300, ph: 7.4, temp: 25 });
  assert.ok(t && t.hardnessKind === 'th');
  const s = taylor({ ta: 100, ch: 300, ph: 7.4, temp: 25, salt: 4 });
  const g = taylorGeometry(s);
  // Le pH d'équilibre est au milieu de la droite TAC–dureté.
  const mid = (g.yTA(s.ta) + g.yH(s.hardness)) / 2;
  assert.ok(Math.abs(g.yPH(s.phEq) - mid) < 0.5, `${g.yPH(s.phEq)} vs ${mid}`);
});

test('review: no chlorine card for bromine or an unset treatment', () => {
  assert.equal(chlorineEfficiency({ fc: 2 }, 'bromine').relevant, false);
  assert.equal(chlorineEfficiency({ fc: 2 }, '').relevant, false);
  assert.equal(chlorineEfficiency({ fc: 2 }, 'salt_electrolysis').relevant, true);
});
