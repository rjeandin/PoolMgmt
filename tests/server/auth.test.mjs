import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGas } from '../helpers/gas-loader.mjs';

const g = loadGas();
const NOW = new Date('2026-12-14T10:00:00Z');
const good = { aud: 'client-1', iss: 'https://accounts.google.com', email: 'Ami@Gmail.com', email_verified: 'true', name: 'Amélie', exp: String(NOW / 1000 + 600) };
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (payload) => `${b64u({ alg: 'RS256' })}.${b64u(payload)}.c2ln`;
let fetched = 0;
const opts = (body, status = 200) => ({ clientId: 'client-1', now: () => NOW, fetchJson: (url) => { fetched++; opts.lastUrl = url; return { status, body }; } });
const unauth = (e) => e.code === 'UNAUTHENTICATED';

test('a valid token returns the normalized email and name', () => {
  const t = jwt(good);
  const r = g.verifyIdToken(t, opts(good));
  assert.equal(r.email, 'ami@gmail.com');
  assert.equal(r.name, 'Amélie');
  assert.equal(opts.lastUrl, 'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(t));
});

test('empty token is rejected', () => assert.throws(() => g.verifyIdToken('', opts(good)), unauth));
test('HTTP 400 is rejected', () => assert.throws(() => g.verifyIdToken(jwt(good), opts({ error: 'x' }, 400)), unauth));
test('wrong audience is rejected', () => assert.throws(() => g.verifyIdToken(jwt(good), opts({ ...good, aud: 'other' })), unauth));
test('expired token is rejected', () => assert.throws(() => g.verifyIdToken(jwt(good), opts({ ...good, exp: String(NOW / 1000) })), unauth));
test('unverified email is rejected', () => assert.throws(() => g.verifyIdToken(jwt(good), opts({ ...good, email_verified: 'false' })), unauth));
test('foreign issuer is rejected', () => assert.throws(() => g.verifyIdToken(jwt(good), opts({ ...good, iss: 'evil.com' })), unauth));
test('boolean email_verified and short issuer are accepted', () => {
  const b = { ...good, email_verified: true, iss: 'accounts.google.com' };
  assert.equal(g.verifyIdToken(jwt(b), opts(b)).email, 'ami@gmail.com');
});

test('implausible tokens are refused locally, without calling Google', () => {
  fetched = 0;
  for (const t of ['t', 'a.b', 'a.b.c.d', 'é.é.é', 'x'.repeat(5000), `${b64u({})}.bm9u.c2ln`,
    jwt({ ...good, aud: 'other' }), jwt({ ...good, iss: 'evil.com' }), jwt({ ...good, exp: String(NOW / 1000 - 1) })]) {
    assert.throws(() => g.verifyIdToken(t, opts(good)), unauth, t.slice(0, 30));
  }
  assert.equal(fetched, 0);
});
