import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, OWNER, codeIs } from '../helpers/world.mjs';

function setup() {
  return world();
}

test('owner first login creates an approved owner account', () => {
  const { g, as } = setup();
  const a = g.touchLogin(as(OWNER));
  assert.equal(a.state, 'approved');
  assert.equal(a.origin, 'owner');
  assert.equal(g.requireApproved(as(OWNER)).email, OWNER);
  assert.equal(g.isOwner(as(OWNER)), true);
});

test('unknown account is ACCOUNT_UNKNOWN', () => {
  const { g, as } = setup();
  assert.equal(g.touchLogin(as('x@gmail.com')), null);
  assert.throws(() => g.requireApproved(as('x@gmail.com')), codeIs('ACCOUNT_UNKNOWN'));
});

test('requestAccess creates a pending account and mails the owner', () => {
  const { g, as, mails } = setup();
  const a = g.requestAccess(as('x@gmail.com'), { displayName: 'X', message: 'voisin' });
  assert.equal(a.state, 'pending');
  assert.equal(a.origin, 'request');
  assert.throws(() => g.requireApproved(as('x@gmail.com')), codeIs('ACCOUNT_PENDING'));
  assert.equal(mails.length, 1);
  assert.equal(mails[0].to, OWNER);
  assert.equal(mails[0].subject, "PoolMgmt – demande d'accès de x@gmail.com");
  assert.match(mails[0].body, /https:\/\/app\.example/);
});

test('requestAccess validates the display name', () => {
  const { g, as } = setup();
  assert.throws(() => g.requestAccess(as('x@gmail.com'), { displayName: '' }), codeIs('VALIDATION'));
  assert.throws(() => g.requestAccess(as('x@gmail.com'), { displayName: 'a'.repeat(61) }), codeIs('VALIDATION'));
});

test('owner approves a request', () => {
  const { g, as } = setup();
  g.requestAccess(as('x@gmail.com'), { displayName: 'X' });
  const a = g.approveAccount(as(OWNER), 'X@gmail.com');
  assert.equal(a.state, 'approved');
  assert.equal(a.validated_by, OWNER);
  assert.equal(g.requireApproved(as('x@gmail.com')).state, 'approved');
  assert.equal(g.approveAccount(as(OWNER), 'x@gmail.com').state, 'approved');
});

test('refused account may request again only after 30 days', () => {
  const { g, as, days } = setup();
  g.requestAccess(as('x@gmail.com'), { displayName: 'X' });
  g.refuseAccount(as(OWNER), 'x@gmail.com');
  assert.throws(() => g.requireApproved(as('x@gmail.com')), codeIs('ACCOUNT_REFUSED'));
  days(10);
  assert.throws(() => g.requestAccess(as('x@gmail.com'), { displayName: 'X' }), codeIs('ACCOUNT_REFUSED'));
  days(21);
  assert.equal(g.requestAccess(as('x@gmail.com'), { displayName: 'X' }).state, 'pending');
});

test('suspend and reactivate', () => {
  const { g, as } = setup();
  g.inviteAccount(as(OWNER), 'x@gmail.com');
  g.suspendAccount(as(OWNER), 'x@gmail.com');
  assert.throws(() => g.requireApproved(as('x@gmail.com')), codeIs('ACCOUNT_SUSPENDED'));
  g.reactivateAccount(as(OWNER), 'x@gmail.com');
  assert.equal(g.requireApproved(as('x@gmail.com')).state, 'approved');
});

test('owner cannot suspend themselves', () => {
  const { g, as } = setup();
  g.touchLogin(as(OWNER));
  assert.throws(() => g.suspendAccount(as(OWNER), OWNER), codeIs('CONFLICT'));
});

test('non-owner cannot approve', () => {
  const { g, as } = setup();
  g.inviteAccount(as(OWNER), 'x@gmail.com');
  g.requestAccess(as('y@gmail.com'), { displayName: 'Y' });
  assert.throws(() => g.approveAccount(as('x@gmail.com'), 'y@gmail.com'), codeIs('FORBIDDEN'));
  assert.throws(() => g.listAccounts(as('x@gmail.com'), {}), codeIs('FORBIDDEN'));
});

test('owner invitation is case-insensitive and mails the invitee', () => {
  const { g, as, mails } = setup();
  g.inviteAccount(as(OWNER), 'Ami@Gmail.com', 'Ami');
  assert.equal(g.requireApproved(as('ami@gmail.com')).origin, 'owner_invite');
  assert.equal(mails.at(-1).to, 'ami@gmail.com');
  assert.equal(mails.at(-1).subject, 'PoolMgmt – vous êtes invité');
});

test('invitation turns a pending request into an approved account', () => {
  const { g, as } = setup();
  g.requestAccess(as('x@gmail.com'), { displayName: 'X' });
  g.inviteAccount(as(OWNER), 'x@gmail.com');
  assert.equal(g.requireApproved(as('x@gmail.com')).state, 'approved');
});

test('setMaxPools bounds the value', () => {
  const { g, as } = setup();
  g.inviteAccount(as(OWNER), 'x@gmail.com');
  assert.equal(g.setMaxPools(as(OWNER), 'x@gmail.com', 5).max_pools, 5);
  assert.throws(() => g.setMaxPools(as(OWNER), 'x@gmail.com', 51), codeIs('VALIDATION'));
});

test('listAccounts filters by state', () => {
  const { g, as } = setup();
  g.requestAccess(as('x@gmail.com'), { displayName: 'X' });
  g.inviteAccount(as(OWNER), 'y@gmail.com');
  assert.deepEqual([...g.listAccounts(as(OWNER), { state: 'pending' }).map((a) => a.email)], ['x@gmail.com']);
});

test('every account change is audited', () => {
  const { g, as, store } = setup();
  g.requestAccess(as('x@gmail.com'), { displayName: 'X' });
  g.approveAccount(as(OWNER), 'x@gmail.com');
  g.suspendAccount(as(OWNER), 'x@gmail.com');
  const actions = store.select('audit').map((r) => r.action);
  assert.deepEqual([...actions], ['account.request', 'account.approve', 'account.suspend']);
});

test('repeated requestAccess while pending mails the owner only once', () => {
  const { g, as, mails } = world();
  g.requestAccess(as('x@gmail.com'), { displayName: 'X' });
  g.requestAccess(as('x@gmail.com'), { displayName: 'X2' });
  g.requestAccess(as('x@gmail.com'), { displayName: 'X3' });
  assert.equal(mails.length, 1);
  assert.equal(g.getAccount(as(OWNER), 'x@gmail.com').display_name, 'X3');
});

test('inviting a refused account is audited as a reactivation', () => {
  const { g, as, store } = world();
  g.requestAccess(as('x@gmail.com'), { displayName: 'X' });
  g.refuseAccount(as(OWNER), 'x@gmail.com');
  g.inviteAccount(as(OWNER), 'x@gmail.com');
  assert.ok(store.select('audit').some((r) => r.action === 'account.reactivate_by_invite'));
});
