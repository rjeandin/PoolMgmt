import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeFiltration, placeSlots } from '../../web/js/filtration.js';

test('hivernage : 0 h', () => {
  assert.equal(computeFiltration({ season: 'winter', waterTemp: 10 }).hours, 0);
});

test('eau à 26 °C, heures creuses 22:30–06:30 : 13 h, en deux plages', () => {
  const r = computeFiltration({ season: 'in_service', waterTemp: 26, offpeak: [{ from: '22:30', to: '06:30' }] });
  assert.equal(r.hours, 13);
  assert.deepEqual(r.slots, [{ from: '22:30', to: '06:30' }, { from: '12:30', to: '17:30' }]);
});

test('chaleur, orage, baignade, abri', () => {
  const days = [{ tmax: 34, tmin: 20, code: 95, rain: 5 }];
  const r = computeFiltration({ season: 'in_service', waterTemp: 28, days, bathing: true, shelter: 'low' });
  assert.equal(r.hours, 14 + 4 + 2 + 2 + 1);
  assert.equal(r.reasons.length, 5);
});

test('minimum, plafond 24 h, filtration continue', () => {
  assert.equal(computeFiltration({ season: 'in_service', waterTemp: 12, minHours: 8 }).hours, 8);
  const c = computeFiltration({ season: 'in_service', waterTemp: 20, continuous: 'Chloramines' });
  assert.equal(c.hours, 24);
  assert.deepEqual(c.slots, [{ from: '00:00', to: '24:00' }]);
});

test("température estimée d'après l'air", () => {
  const r = computeFiltration({ season: 'in_service', waterTemp: null, days: [{ tmax: 24, tmin: 14, code: 1, rain: 0 }] });
  assert.equal(r.hours, 9.5);
  assert.match(r.reasons[0], /estimée/);
});

test('placeSlots : deux fenêtres creuses, pas de troisième plage', () => {
  const s = placeSlots(12, [{ from: '01:00', to: '06:00' }, { from: '12:00', to: '14:00' }]);
  assert.equal(s.length, 2);
  assert.deepEqual(s[0], { from: '01:00', to: '06:00' });
  assert.deepEqual(s[1], { from: '12:00', to: '19:00' });
  assert.deepEqual(placeSlots(4, []), [{ from: '13:00', to: '17:00' }]);
});

test('hivernage actif : température ÷ 3, 2 h au moins, plus par gel', () => {
  assert.equal(computeFiltration({ season: 'winter_active', waterTemp: 9 }).hours, 3);
  assert.equal(computeFiltration({ season: 'winter_active', waterTemp: 4 }).hours, 2);
  const g = computeFiltration({ season: 'winter_active', waterTemp: 6, days: [{ tmax: 1, tmin: -6, code: 71, rain: 0 }] });
  assert.equal(g.hours, 8);
  assert.ok(g.reasons.some((r) => /Gel annoncé/.test(r)));
  const r = computeFiltration({ season: 'restart', waterTemp: 13 });
  assert.ok(r.reasons.some((x) => /Remise en route/.test(x)));
});
