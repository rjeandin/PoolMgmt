import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, OWNER, codeIs } from '../helpers/world.mjs';

function setup() {
  const w = world('2026-06-15T10:00:00Z');
  const owner = w.as(OWNER);
  w.g.touchLogin(owner);
  const p = w.g.createPool(owner, { name: 'A', volume_m3: 48 });
  for (const [e, r] of [['u@gmail.com', 'user'], ['r@gmail.com', 'reader'], ['v@gmail.com', 'user']]) {
    w.g.inviteAccount(owner, e);
    w.g.inviteMember(owner, p.id, e, r);
  }
  return { ...w, owner, p, u: w.as('u@gmail.com'), r: w.as('r@gmail.com'), v: w.as('v@gmail.com') };
}

test('classify uses green and orange bands, unbounded ends allowed', () => {
  const { g } = world();
  const b = { g: [7.0, 7.4], o: [6.8, 7.6] };
  assert.equal(g.classify(7.2, b), 'green');
  assert.equal(g.classify(7.5, b), 'orange');
  assert.equal(g.classify(7.9, b), 'red');
  assert.equal(g.classify(700, { g: [650, null], o: [550, null] }), 'green');
  assert.equal(g.classify(5, null), null);
});

test('free chlorine bands follow the stabiliser (CYA)', () => {
  const { g } = world();
  assert.deepEqual(JSON.parse(JSON.stringify(g.fcBands(0))), { g: [1.5, 3], o: [1, 5] });
  const b = g.fcBands(40);
  assert.equal(b.g[0], 4.6);
  assert.equal(b.o[0], 3);
  assert.equal(b.o[1], 16);
});

test('derived values: combined chlorine and Langelier index', () => {
  const { g } = world();
  const d = g.deriveValues({ fc: 1.2, tc: 1.5, ph: 7.5, temp: 27, ch: 300, ta: 100 });
  assert.equal(d.cc, 0.3);
  assert.ok(Math.abs(d.lsi - 0.03) <= 0.02, String(d.lsi));
  assert.equal(g.deriveValues({ ph: 7.2 }).lsi, undefined);
});

test('a user records a measurement; dashboard shows latest values with colours', () => {
  const { g, u, p, sheets } = setup();
  const m = g.addMeasurement(u, p.id, { source: 'manual', values: { ph: '7,9', fc: 1.2, temp: 26 }, note: 'après orage' });
  assert.equal(m.values.ph, 7.9);
  assert.equal(sheets.size, 1);
  const d = g.getPoolDetails(u, p.id);
  assert.equal(d.latest.ph.value, 7.9);
  assert.equal(d.latest.ph.color, 'red');
  assert.equal(d.latest.temp.color, null);
  assert.equal(d.bands.ph.g[0], 7);
});

test('invalid values and readers are refused', () => {
  const { g, u, r, p } = setup();
  assert.throws(() => g.addMeasurement(u, p.id, { source: 'manual', values: { ph: 15 } }), codeIs('VALIDATION'));
  assert.throws(() => g.addMeasurement(u, p.id, { source: 'manual', values: { evil: 1 } }), codeIs('VALIDATION'));
  assert.throws(() => g.addMeasurement(u, p.id, { source: 'manual', values: {} }), codeIs('VALIDATION'));
  assert.throws(() => g.addMeasurement(u, p.id, { source: 'fax', values: { ph: 7 } }), codeIs('VALIDATION'));
  assert.throws(() => g.addMeasurement(u, p.id, { source: 'manual', values: { ph: 7 }, taken_at: '2027-01-01T00:00:00Z' }), codeIs('VALIDATION'));
  assert.throws(() => g.addMeasurement(r, p.id, { source: 'manual', values: { ph: 7 } }), codeIs('FORBIDDEN'));
});

test('an older measurement does not replace a newer latest value', () => {
  const { g, u, p } = setup();
  g.addMeasurement(u, p.id, { source: 'manual', values: { ph: 7.2 } });
  g.addMeasurement(u, p.id, { source: 'spintouch', values: { ph: 7.6, cya: 40 }, taken_at: '2026-06-01T08:00:00Z' });
  const d = g.getPoolDetails(u, p.id);
  assert.equal(d.latest.ph.value, 7.2);
  assert.equal(d.latest.cya.value, 40);
  assert.equal(d.bands.fc.g[0], 4.6);
});

test('list by period crosses yearly partitions, newest first', () => {
  const { g, u, p, sheets, clock } = setup();
  g.addMeasurement(u, p.id, { source: 'manual', values: { ph: 7.1 }, taken_at: '2025-12-30T10:00:00Z' });
  g.addMeasurement(u, p.id, { source: 'manual', values: { ph: 7.3 }, taken_at: '2026-01-02T10:00:00Z' });
  g.addMeasurement(u, p.id, { source: 'manual', values: { ph: 7.5 }, taken_at: '2026-06-10T10:00:00Z' });
  assert.equal(sheets.size, 2);
  const all = g.listMeasurements(u, p.id, { from: '2025-12-01T00:00:00Z', to: '2026-02-01T00:00:00Z' });
  assert.deepEqual([...all.map((m) => m.values.ph)], [7.3, 7.1]);
});

test('delete: author within 24 h or admin; latest value recomputed', () => {
  const { g, u, v, owner, p, clock } = setup();
  const a = g.addMeasurement(u, p.id, { source: 'manual', values: { ph: 7.2 }, taken_at: '2026-06-14T10:00:00Z' });
  const b = g.addMeasurement(u, p.id, { source: 'manual', values: { ph: 7.8 } });
  assert.throws(() => g.deleteMeasurement(v, p.id, b.id, b.taken_at), codeIs('FORBIDDEN'));
  g.deleteMeasurement(u, p.id, b.id, b.taken_at);
  assert.equal(g.getPoolDetails(u, p.id).latest.ph.value, 7.2);
  clock.t = new Date('2026-06-17T10:00:00Z');
  assert.throws(() => g.deleteMeasurement(u, p.id, a.id, a.taken_at), codeIs('FORBIDDEN'));
  g.deleteMeasurement(owner, p.id, a.id, a.taken_at);
  assert.equal(g.getPoolDetails(u, p.id).latest.ph, undefined);
});

test('with active oxygen treatment, free chlorine is informative', () => {
  const { g, owner, u, p } = setup();
  g.setEquipment(owner, p.id, 'treatment', { subtype: 'active_oxygen_liquid', details: {} });
  g.addMeasurement(u, p.id, { source: 'manual', values: { fc: 0.1 } });
  const d = g.getPoolDetails(u, p.id);
  assert.equal(d.bands.fc, undefined);
  assert.equal(d.latest.fc.color, null);
});

test('an admin overrides a band; others cannot', () => {
  const { g, owner, u, p } = setup();
  assert.throws(() => g.setTarget(u, p.id, 'ph', { g: [7.2, 7.6], o: [7.0, 7.8] }), codeIs('FORBIDDEN'));
  assert.throws(() => g.setTarget(owner, p.id, 'ph', { g: [7.6, 7.2], o: [7.0, 7.8] }), codeIs('VALIDATION'));
  g.setTarget(owner, p.id, 'ph', { g: [7.2, 7.6], o: [7.0, 7.8] });
  g.setTarget(owner, p.id, 'ao', { g: [30, 60], o: [20, 80] });
  const d = g.getPoolDetails(u, p.id);
  assert.deepEqual([...d.bands.ph.g], [7.2, 7.6]);
  assert.deepEqual([...d.overrides].sort(), ['ao', 'ph']);
  g.setTarget(owner, p.id, 'ph', null);
  assert.deepEqual([...g.getPoolDetails(u, p.id).bands.ph.g], [7, 7.4]);
});

test('deleting finds the latest value in an older year; odd parameter names are refused', () => {
  const { g, owner, u, p } = setup();
  g.addMeasurement(u, p.id, { source: 'manual', values: { cya: 30 }, taken_at: '2023-05-01T10:00:00Z' });
  const b = g.addMeasurement(u, p.id, { source: 'manual', values: { cya: 50 } });
  g.deleteMeasurement(owner, p.id, b.id, b.taken_at);
  assert.equal(g.getPoolDetails(u, p.id).latest.cya.value, 30);
  assert.throws(() => g.setTarget(owner, p.id, '__proto__', { g: [1, 2], o: [0, 3] }), codeIs('VALIDATION'));
  assert.throws(() => g.addMeasurement(u, p.id, { source: 'manual', values: { constructor: 1 } }), codeIs('VALIDATION'));
});

test('a measurement may be only a dated photo; with neither value nor photo it is refused', () => {
  const { g, u, p } = setup();
  const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString('base64');
  const { id } = g.uploadAttachment(u, p.id, { mime: 'image/jpeg', base64: JPEG, kind: 'measurement_photo' });
  const m = g.addMeasurement(u, p.id, { source: 'spintouch', values: {}, taken_at: '2026-06-14T09:00:00.000Z', attachment_id: id });
  assert.equal(m.attachment_id, id);
  assert.equal(m.taken_at, '2026-06-14T09:00:00.000Z');
  const rows = g.listMeasurements(u, p.id, { from: '2026-06-01T00:00:00Z' });
  assert.equal(rows.length, 1);
  assert.equal(Object.keys(rows[0].values).length, 0);
  assert.throws(() => g.addMeasurement(u, p.id, { source: 'manual', values: {} }), codeIs('VALIDATION'));
});

test('a resent entry with the same request_id is recorded once', async () => {
  const { owner, p, ...w } = setup();
  const req = { action: 'addMeasurement', clientVersion: w.g.APP_VERSION, payload: { poolId: p.id, request_id: 'abc-123456', measurement: { source: 'manual', values: { ph: 7.2 } } } };
  const r1 = w.g.handle(req, owner, { verify: () => ({ email: OWNER }) });
  const r2 = w.g.handle(req, owner, { verify: () => ({ email: OWNER }) });
  assert.ok(r1.ok && r2.ok);
  assert.equal(JSON.stringify(r2.data), JSON.stringify(r1.data));
  assert.equal(w.g.listMeasurements(owner, p.id, {}).length, 1);
});

test('Scuba3s : source reconnue, « <20 » gardé avec son sens, couleur selon le régime, analyse complète', () => {
  const w = setup();
  w.g.setEquipment(w.owner, w.p.id, 'treatment', { subtype: 'chlorine_liquid', details: {} });
  const m = w.g.addMeasurement(w.u, w.p.id, { source: 'scuba3s', values: { cya: '<20', ph: '7,3', ta: '>300' } });
  assert.equal(m.values.cya, 20);
  assert.equal(JSON.stringify(m.qualifiers), JSON.stringify({ cya: '<', ta: '>' }));
  assert.equal(m.values._q, undefined);
  let d = w.g.getPoolDetails(w.u, w.p.id);
  assert.equal(d.latest.cya.qualifier, '<');
  assert.equal(d.latest.cya.color, 'green'); // non stabilisé : 0 à 20 visés
  assert.equal(d.latest.ph.qualifier, undefined);
  // Régime galets (30 à 50 visés) : « moins de 20 » est trop bas.
  w.g.setEquipment(w.owner, w.p.id, 'treatment', { subtype: 'chlorine_tablets', details: {} });
  d = w.g.getPoolDetails(w.u, w.p.id);
  assert.equal(d.latest.cya.color, 'red');
  const list = w.g.listMeasurements(w.u, w.p.id, {});
  assert.equal(JSON.stringify(list[0].qualifiers), JSON.stringify({ cya: '<', ta: '>' }));
  // Suppression : la dernière valeur repart d'une mesure précise, sans marque.
  w.g.addMeasurement(w.u, w.p.id, { source: 'manual', values: { cya: 40 }, taken_at: '2026-06-14T10:00:00Z' });
  w.g.deleteEntry(w.u, w.p.id, 'measurements', m.id, m.taken_at);
  d = w.g.getPoolDetails(w.u, w.p.id);
  assert.equal(d.latest.cya.value, 40);
  assert.equal(d.latest.cya.qualifier, undefined);
  assert.throws(() => w.g.addMeasurement(w.u, w.p.id, { source: 'manual', values: { cya: '<<20' } }), codeIs('VALIDATION'));
  assert.throws(() => w.g.addMeasurement(w.u, w.p.id, { source: 'manual', values: { cya: '<9999' } }), codeIs('VALIDATION'));
});

test('import CSV : « <20 » accepté, marque jamais prise pour un paramètre', () => {
  const w = setup();
  const r = w.g.importMeasurements(w.owner, w.p.id, { source: 'scuba3s', rows: [{ line: 2, taken_at: '2026-06-10T09:00:00Z', values: { cya: '<20', ph: 7.2 } }] });
  assert.equal(r.imported, 1);
  const d = w.g.getPoolDetails(w.u, w.p.id);
  assert.equal(d.latest.cya.qualifier, '<');
  assert.equal(d.latest._q, undefined);
  assert.equal(w.store.select('latest_values').filter((x) => x.param === '_q').length, 0);
});
