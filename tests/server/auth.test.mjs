import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGas } from '../helpers/gas-loader.mjs';

const g = loadGas();
const NOW = new Date('2026-12-14T10:00:00Z');
const good = { aud: 'client-1', iss: 'https://accounts.google.com', email: 'Ami@Gmail.com', email_verified: 'true', name: 'Ami', exp: String(NOW / 1000 + 600) };
const opts = (body, status = 200) => ({ clientId: 'client-1', now: () => NOW, fetchJson: (url) => { opts.lastUrl = url; return { status, body }; } });
const unauth = (e) => e.code === 'UNAUTHENTICATED';

test('a valid token returns the normalized email and name', () => {
  const o = opts(good);
  const r = g.verifyIdToken('tok/en', o);
  assert.equal(r.email, 'ami@gmail.com');
  assert.equal(r.name, 'Ami');
  assert.equal(opts.lastUrl, 'https://oauth2.googleapis.com/tokeninfo?id_token=tok%2Fen');
});

test('empty token is rejected', () => assert.throws(() => g.verifyIdToken('', opts(good)), unauth));
test('HTTP 400 is rejected', () => assert.throws(() => g.verifyIdToken('t', opts({ error: 'x' }, 400)), unauth));
test('wrong audience is rejected', () => assert.throws(() => g.verifyIdToken('t', opts({ ...good, aud: 'other' })), unauth));
test('expired token is rejected', () => assert.throws(() => g.verifyIdToken('t', opts({ ...good, exp: String(NOW / 1000) })), unauth));
test('unverified email is rejected', () => assert.throws(() => g.verifyIdToken('t', opts({ ...good, email_verified: 'false' })), unauth));
test('foreign issuer is rejected', () => assert.throws(() => g.verifyIdToken('t', opts({ ...good, iss: 'evil.com' })), unauth));
test('boolean email_verified and short issuer are accepted', () => {
  assert.equal(g.verifyIdToken('t', opts({ ...good, email_verified: true, iss: 'accounts.google.com' })).email, 'ami@gmail.com');
});
