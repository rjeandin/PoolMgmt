import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, OWNER } from '../helpers/world.mjs';

const verify = (tok) => {
  if (!tok || tok === 'bad') { const { g } = world(); throw new g.AppError('UNAUTHENTICATED', 'x'); }
  return { email: tok, name: 'Nom ' + tok };
};
function setup() {
  const w = world();
  const call = (action, payload, idToken, clientVersion = w.g.APP_VERSION) =>
    JSON.parse(JSON.stringify(w.g.handle({ action, payload, idToken, clientVersion }, w.as(null), { verify })));
  return { ...w, call };
}

test('version needs no token', () => {
  const { call, g } = setup();
  const r = call('version', null, null);
  assert.equal(r.ok, true);
  assert.deepEqual(r.data, { version: g.APP_VERSION, schema: g.SCHEMA_VERSION });
  assert.equal(r.serverVersion, g.APP_VERSION);
});

test('an incompatible client gets UPDATE_REQUIRED', () => {
  const { call } = setup();
  const r = call('me', null, OWNER, '0.0.9');
  assert.equal(r.error.code, 'UPDATE_REQUIRED');
  assert.ok(r.serverVersion);
});

test('a rejected token gets UNAUTHENTICATED', () => {
  assert.equal(setup().call('me', null, 'bad').error.code, 'UNAUTHENTICATED');
});

test('me for an unknown user has no account', () => {
  const r = setup().call('me', null, 'x@gmail.com');
  assert.deepEqual(r.data, { email: 'x@gmail.com', name: 'Nom x@gmail.com', isOwner: false, account: null, pools: [] });
});

test('me for the owner lists their pools', () => {
  const { call } = setup();
  call('createPool', { name: 'P', volume_m3: 48 }, OWNER);
  const r = call('me', null, OWNER);
  assert.equal(r.data.isOwner, true);
  assert.equal(r.data.account.state, 'approved');
  assert.equal(r.data.pools[0].role, 'admin');
});

test('a pending account cannot create a pool', () => {
  const { call } = setup();
  call('requestAccess', { displayName: 'X' }, 'x@gmail.com');
  assert.equal(call('createPool', { name: 'P', volume_m3: 48 }, 'x@gmail.com').error.code, 'ACCOUNT_PENDING');
});

test('a suspended account is refused on its next request', () => {
  const { call } = setup();
  call('me', null, OWNER);
  call('inviteAccount', { email: 'x@gmail.com' }, OWNER);
  assert.equal(call('listMyPools', null, 'x@gmail.com').ok, true);
  call('suspendAccount', { email: 'x@gmail.com' }, OWNER);
  assert.equal(call('listMyPools', null, 'x@gmail.com').error.code, 'ACCOUNT_SUSPENDED');
});

test('an unknown action is VALIDATION', () => {
  const { call } = setup();
  call('me', null, OWNER);
  assert.equal(call('dropTables', null, OWNER).error.code, 'VALIDATION');
});

test('an unexpected exception becomes INTERNAL without details', () => {
  const { g, as } = setup();
  const ctx = as(null);
  ctx.store = { select() { throw new Error('secret stack'); } };
  const r = g.handle({ action: 'me', idToken: OWNER, clientVersion: g.APP_VERSION }, ctx, { verify });
  assert.equal(r.error.code, 'INTERNAL');
  assert.equal(r.error.message, 'Erreur interne');
});

test('member actions are routed with their payload', () => {
  const { call } = setup();
  const p = call('createPool', { name: 'P', volume_m3: 48 }, OWNER).data;
  call('inviteAccount', { email: 'u@gmail.com' }, OWNER);
  assert.equal(call('inviteMember', { poolId: p.id, email: 'u@gmail.com', role: 'reader' }, OWNER).data.status, 'active');
  assert.equal(call('setMemberRole', { poolId: p.id, email: 'u@gmail.com', role: 'user' }, OWNER).data.role, 'user');
  assert.equal(call('listMembers', { poolId: p.id }, 'u@gmail.com').data.length, 2);
  assert.equal(call('removeMember', { poolId: p.id, email: 'u@gmail.com' }, OWNER).ok, true);
});
