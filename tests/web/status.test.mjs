import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waterStatus, gaugePos, timelineSegments } from '../../web/js/status.js';

test('waterStatus: worst colour wins; no measurement → none', () => {
  assert.deepEqual(waterStatus({}), { level: 'none', label: 'Aucune mesure', lastAt: null });
  const at = '2026-12-14T08:00:00Z';
  assert.equal(waterStatus({ ph: { value: 7.2, color: 'green', taken_at: at } }).level, 'ok');
  assert.equal(waterStatus({ ph: { value: 7.2, color: 'green', taken_at: at }, fc: { value: 0.6, color: 'orange', taken_at: '2026-12-13T08:00:00Z' } }).label, 'À surveiller');
  const s = waterStatus({ ph: { value: 7.9, color: 'red', taken_at: at }, temp: { value: 9, color: null, taken_at: '2026-12-10T08:00:00Z' } });
  assert.deepEqual(s, { level: 'bad', label: 'À corriger', lastAt: at });
  // Seulement des valeurs informatives (température) : pas d'avis sur l'eau.
  assert.equal(waterStatus({ temp: { value: 9, color: null, taken_at: at } }).level, 'unknown');
});

test('gaugePos: position in the orange range, clamped; null without a band', () => {
  const b = { g: [7.0, 7.4], o: [6.8, 7.6] };
  assert.equal(gaugePos(6.8, b), 0);
  assert.equal(gaugePos(7.2, b), 50);
  assert.equal(gaugePos(9, b), 100);
  assert.equal(gaugePos(5, null), null);
  assert.equal(gaugePos(5, { g: [null, null], o: [null, null] }), null);
  // Borne haute absente (redox ≥ 650) : échelle étendue de 20 %.
  const r = gaugePos(700, { g: [650, null], o: [550, null] });
  assert.ok(r > 50 && r < 100, String(r));
});

test('timelineSegments: minutes 0..1440, ranges across midnight are split', () => {
  assert.deepEqual(timelineSegments([], [{ from: '22:00', to: '06:00' }]), { run: [], cheap: [{ from: 1320, to: 1440 }, { from: 0, to: 360 }] });
  assert.deepEqual(timelineSegments([{ from: '10:30', to: '14:00' }], []).run, [{ from: 630, to: 840 }]);
  assert.deepEqual(timelineSegments([{ from: '23:00', to: '01:00' }], []).run, [{ from: 1380, to: 1440 }, { from: 0, to: 60 }]);
  assert.deepEqual(timelineSegments([{ from: '00:00', to: '24:00' }], []).run, [{ from: 0, to: 1440 }]);
});
