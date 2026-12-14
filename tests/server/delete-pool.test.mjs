import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, OWNER, codeIs } from '../helpers/world.mjs';

function setup() {
  const w = world();
  const owner = w.as(OWNER);
  w.g.touchLogin(owner);
  w.g.inviteAccount(owner, 'a@gmail.com');
  w.g.inviteAccount(owner, 'u@gmail.com');
  const a = w.as('a@gmail.com');
  w.g.touchLogin(a);
  const p = w.g.createPool(a, { name: 'Maison', volume_m3: 48 });
  w.g.inviteMember(a, p.id, 'u@gmail.com', 'user');
  return { ...w, owner, a, u: w.as('u@gmail.com'), p };
}

test('an admin deletes a pool after typing its name; members lose it', () => {
  const { g, a, u, p } = setup();
  assert.throws(() => g.deletePool(a, p.id, 'maison x'), codeIs('VALIDATION'));
  g.deletePool(a, p.id, ' Maison ');
  assert.equal(g.listMyPools(a).length, 0);
  assert.equal(g.listMyPools(u).length, 0);
  assert.throws(() => g.getPoolDetails(a, p.id), codeIs('NOT_FOUND'));
});

test('a deleted pool frees a slot in the pool limit', () => {
  const { g, a, p } = setup();
  g.createPool(a, { name: 'B', volume_m3: 10 });
  g.createPool(a, { name: 'C', volume_m3: 10 });
  assert.throws(() => g.createPool(a, { name: 'D', volume_m3: 10 }), codeIs('LIMIT_REACHED'));
  g.deletePool(a, p.id, 'Maison');
  assert.ok(g.createPool(a, { name: 'D', volume_m3: 10 }).id);
});

test('a user cannot delete; the owner can delete any pool', () => {
  const { g, owner, u, p, store } = setup();
  assert.throws(() => g.deletePool(u, p.id, 'Maison'), codeIs('FORBIDDEN'));
  g.deletePool(owner, p.id, 'Maison');
  assert.ok(store.select('audit').some((r) => r.action === 'pool.delete' && r.target === p.id));
});

test('touchLogin writes the login time at most once an hour', () => {
  const { g, a, store, clock } = setup();
  const t0 = store.select('accounts', (x) => x.email === 'a@gmail.com')[0].last_login_at;
  clock.t = new Date(clock.t.getTime() + 30 * 60000);
  g.touchLogin(a);
  assert.equal(store.select('accounts', (x) => x.email === 'a@gmail.com')[0].last_login_at, t0);
  clock.t = new Date(clock.t.getTime() + 31 * 60000);
  g.touchLogin(a);
  assert.notEqual(store.select('accounts', (x) => x.email === 'a@gmail.com')[0].last_login_at, t0);
});

test('deleting and recreating pools does not bypass the limit (rolling 30 days)', () => {
  const { g, a, p, days } = setup();
  g.deletePool(a, p.id, 'Maison');
  // max_pools = 3 : au plus 6 créations sur 30 jours, suppressions comprises (Maison compte déjà).
  for (let i = 0; i < 5; i++) { const x = g.createPool(a, { name: 'T' + i, volume_m3: 10 }); g.deletePool(a, x.id, 'T' + i); }
  assert.throws(() => g.createPool(a, { name: 'Trop', volume_m3: 10 }), codeIs('LIMIT_REACHED'));
  days(31);
  assert.ok(g.createPool(a, { name: 'Plus tard', volume_m3: 10 }).id);
});
