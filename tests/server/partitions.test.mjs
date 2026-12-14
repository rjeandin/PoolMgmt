import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, OWNER } from '../helpers/world.mjs';

test('a partition is created once per pool and year, then reused', () => {
  const w = world();
  const owner = w.as(OWNER);
  w.g.touchLogin(owner);
  const p = w.g.createPool(owner, { name: 'A', volume_m3: 48 });
  assert.equal(w.g.partitionStore(owner, p.id, 2026, false), null);
  const s1 = w.g.partitionStore(owner, p.id, 2026, true);
  assert.ok(s1.hasTable('measurements'));
  const s2 = w.g.partitionStore(w.as(OWNER), p.id, 2026, true);
  assert.equal(s1, s2);
  w.g.partitionStore(owner, p.id, 2027, true);
  assert.equal(w.sheets.size, 2);
  assert.equal(w.store.select('partitions').length, 2);
  assert.match([...w.sheets.values()][0].name, /^PoolMgmt-.+-2026$/);
});

test('schema 3 adds partitions, targets and latest_values', () => {
  const w = world();
  ['partitions', 'targets', 'latest_values'].forEach((t) => assert.ok(w.store.hasTable(t), t));
  assert.ok(Number(w.store.getMeta('schema_version')) >= 3);
});
