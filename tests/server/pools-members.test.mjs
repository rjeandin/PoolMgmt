import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, OWNER, codeIs } from '../helpers/world.mjs';

function setup() {
  const w = world();
  w.g.touchLogin(w.as(OWNER));
  w.g.inviteAccount(w.as(OWNER), 'admin@gmail.com');
  w.mails.length = 0;
  return w;
}
const pool = (g, ctx, name = 'Desjoyaux') => g.createPool(ctx, { name, volume_m3: 48 });

test('creating a pool makes the creator admin', () => {
  const { g, as } = setup();
  const p = pool(g, as('admin@gmail.com'));
  assert.equal(p.timezone, 'Europe/Paris');
  assert.equal(p.season_state, 'in_service');
  assert.deepEqual({ ...g.listMyPools(as('admin@gmail.com'))[0] }, { id: p.id, name: 'Desjoyaux', role: 'admin' });
});

test('pool limit is 3, owner is not limited', () => {
  const { g, as } = setup();
  for (let i = 0; i < 3; i++) pool(g, as('admin@gmail.com'), 'P' + i);
  assert.throws(() => pool(g, as('admin@gmail.com'), 'P4'), codeIs('LIMIT_REACHED'));
  for (let i = 0; i < 4; i++) pool(g, as(OWNER), 'O' + i);
});

test('pool fields are validated', () => {
  const { g, as } = setup();
  assert.throws(() => g.createPool(as('admin@gmail.com'), { name: 'X', volume_m3: 0 }), codeIs('VALIDATION'));
  assert.throws(() => g.createPool(as('admin@gmail.com'), { name: '  ', volume_m3: 48 }), codeIs('VALIDATION'));
  assert.throws(() => g.createPool(as('admin@gmail.com'), { name: 'X', volume_m3: 2001 }), codeIs('VALIDATION'));
});

test('a user member cannot invite', () => {
  const { g, as } = setup();
  const p = pool(g, as('admin@gmail.com'));
  g.inviteAccount(as(OWNER), 'u@gmail.com');
  g.inviteMember(as('admin@gmail.com'), p.id, 'u@gmail.com', 'user');
  assert.throws(() => g.inviteMember(as('u@gmail.com'), p.id, 'z@gmail.com', 'reader'), codeIs('FORBIDDEN'));
});

test('inviting an unknown address waits for owner validation', () => {
  const { g, as, mails } = setup();
  const p = pool(g, as('admin@gmail.com'));
  const m = g.inviteMember(as('admin@gmail.com'), p.id, 'New@Gmail.com', 'user');
  assert.equal(m.status, 'pending');
  assert.equal(g.getAccount(as(OWNER), 'new@gmail.com').origin, 'admin_invite');
  assert.equal(mails[0].to, OWNER);
  assert.equal(mails[0].subject, 'PoolMgmt – validation demandée pour new@gmail.com (invité par admin@gmail.com sur Desjoyaux)');
  assert.equal(g.listMyPools(as('new@gmail.com')).length, 0);
  g.approveAccount(as(OWNER), 'new@gmail.com');
  assert.equal(g.listMyPools(as('new@gmail.com'))[0].role, 'user');
});

test('invitation conflicts: existing member, refused or suspended account', () => {
  const { g, as } = setup();
  const p = pool(g, as('admin@gmail.com'));
  assert.throws(() => g.inviteMember(as('admin@gmail.com'), p.id, 'admin@gmail.com', 'user'), codeIs('CONFLICT'));
  g.inviteAccount(as(OWNER), 's@gmail.com');
  g.suspendAccount(as(OWNER), 's@gmail.com');
  assert.throws(() => g.inviteMember(as('admin@gmail.com'), p.id, 's@gmail.com', 'user'), codeIs('CONFLICT'));
  assert.throws(() => g.inviteMember(as('admin@gmail.com'), p.id, 'x@gmail.com', 'boss'), codeIs('VALIDATION'));
});

test('the last admin cannot be demoted or removed', () => {
  const { g, as } = setup();
  const p = pool(g, as('admin@gmail.com'));
  assert.throws(() => g.setMemberRole(as('admin@gmail.com'), p.id, 'admin@gmail.com', 'user'), codeIs('CONFLICT'));
  assert.throws(() => g.removeMember(as('admin@gmail.com'), p.id, 'admin@gmail.com'), codeIs('CONFLICT'));
  g.inviteAccount(as(OWNER), 'b@gmail.com');
  g.inviteMember(as('admin@gmail.com'), p.id, 'b@gmail.com', 'admin');
  g.setMemberRole(as('admin@gmail.com'), p.id, 'admin@gmail.com', 'user');
  assert.equal(g.listMyPools(as('admin@gmail.com'))[0].role, 'user');
});

test('a reader can list members but not change roles', () => {
  const { g, as } = setup();
  const p = pool(g, as('admin@gmail.com'));
  g.inviteAccount(as(OWNER), 'r@gmail.com');
  g.inviteMember(as('admin@gmail.com'), p.id, 'r@gmail.com', 'reader');
  assert.equal(g.listMembers(as('r@gmail.com'), p.id).length, 2);
  assert.throws(() => g.setMemberRole(as('r@gmail.com'), p.id, 'r@gmail.com', 'admin'), codeIs('FORBIDDEN'));
});

test('a stranger gets FORBIDDEN and an unknown pool NOT_FOUND', () => {
  const { g, as } = setup();
  const p = pool(g, as('admin@gmail.com'));
  g.inviteAccount(as(OWNER), 'z@gmail.com');
  assert.throws(() => g.listMembers(as('z@gmail.com'), p.id), codeIs('FORBIDDEN'));
  assert.throws(() => g.listMembers(as('z@gmail.com'), 'nope'), codeIs('NOT_FOUND'));
});

test('removed member loses access', () => {
  const { g, as } = setup();
  const p = pool(g, as('admin@gmail.com'));
  g.inviteAccount(as(OWNER), 'u@gmail.com');
  g.inviteMember(as('admin@gmail.com'), p.id, 'u@gmail.com', 'user');
  g.removeMember(as('admin@gmail.com'), p.id, 'u@gmail.com');
  assert.equal(g.listMyPools(as('u@gmail.com')).length, 0);
});

test('owner lists all pools with their admins', () => {
  const { g, as } = setup();
  pool(g, as('admin@gmail.com'));
  const all = g.listAllPools(as(OWNER));
  assert.equal(all.length, 1);
  assert.deepEqual([...all[0].admins], ['admin@gmail.com']);
  assert.throws(() => g.listAllPools(as('admin@gmail.com')), codeIs('FORBIDDEN'));
});

test('an admin whose account is suspended does not count as active admin', () => {
  const { g, as } = setup();
  const p = pool(g, as('admin@gmail.com'));
  g.inviteAccount(as(OWNER), 'b@gmail.com');
  g.inviteMember(as('admin@gmail.com'), p.id, 'b@gmail.com', 'admin');
  g.suspendAccount(as(OWNER), 'b@gmail.com');
  assert.throws(() => g.setMemberRole(as('admin@gmail.com'), p.id, 'admin@gmail.com', 'user'), codeIs('CONFLICT'));
});

test('a pool admin may invite at most 10 unknown addresses per day; a mail failure does not block', () => {
  const w = world();
  const owner = w.as(OWNER);
  w.g.touchLogin(owner);
  w.g.inviteAccount(owner, 'adm@gmail.com');
  const adm = w.as('adm@gmail.com');
  w.g.touchLogin(adm);
  const p = w.g.createPool(adm, { name: 'P', volume_m3: 40 });
  for (let i = 0; i < 10; i++) w.g.inviteMember(adm, p.id, `x${i}@gmail.com`, 'reader');
  assert.throws(() => w.g.inviteMember(adm, p.id, 'x10@gmail.com', 'reader'), codeIs('LIMIT_REACHED'));
  w.days(1);
  const broken = { ...adm, mailer: { send: () => { throw new Error('quota Gmail'); } } };
  assert.ok(w.g.inviteMember(broken, p.id, 'x11@gmail.com', 'reader').id);
});
