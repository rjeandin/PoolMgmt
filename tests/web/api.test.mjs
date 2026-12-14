import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi, ApiError } from '../../web/js/api.js';
import { APP_VERSION } from '../../web/js/version.js';

function fakeFetch(response) {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url, init });
    if (response instanceof Error) throw response;
    return { json: async () => response };
  };
  return { impl, calls };
}

test('call posts text/plain JSON with token and client version', async () => {
  const f = fakeFetch({ ok: true, data: { a: 1 }, serverVersion: '0.1.0' });
  const api = createApi({ url: 'https://srv', fetchImpl: f.impl, getToken: () => 'tok' });
  assert.deepEqual(await api.call('me'), { a: 1 });
  const { url, init } = f.calls[0];
  assert.equal(url, 'https://srv');
  assert.equal(init.method, 'POST');
  assert.equal(init.headers['Content-Type'], 'text/plain;charset=utf-8');
  assert.deepEqual(JSON.parse(init.body), { action: 'me', payload: null, idToken: 'tok', clientVersion: APP_VERSION });
  assert.equal(api.serverVersion, '0.1.0');
});

test('UNAUTHENTICATED calls onAuthError then rejects with the code', async () => {
  let called = 0;
  const f = fakeFetch({ ok: false, error: { code: 'UNAUTHENTICATED', message: 'x' } });
  const api = createApi({ url: 'u', fetchImpl: f.impl, getToken: () => 't', onAuthError: () => called++ });
  await assert.rejects(api.call('me'), (e) => e instanceof ApiError && e.code === 'UNAUTHENTICATED');
  assert.equal(called, 1);
});

test('UPDATE_REQUIRED calls onUpdateRequired', async () => {
  let called = 0;
  const f = fakeFetch({ ok: false, error: { code: 'UPDATE_REQUIRED', message: 'x' } });
  const api = createApi({ url: 'u', fetchImpl: f.impl, getToken: () => 't', onUpdateRequired: () => called++ });
  await assert.rejects(api.call('me'), (e) => e.code === 'UPDATE_REQUIRED');
  assert.equal(called, 1);
});

test('a network failure becomes NETWORK', async () => {
  const f = fakeFetch(new TypeError('Failed to fetch'));
  const api = createApi({ url: 'u', fetchImpl: f.impl, getToken: () => 't' });
  await assert.rejects(api.call('me'), (e) => e.code === 'NETWORK' && e.message === 'Connexion impossible');
});

function countingFetch() {
  const calls = [];
  const impl = async (url, init) => { const b = JSON.parse(init.body); calls.push(b.action); return { json: async () => ({ ok: true, data: { n: calls.length } }) }; };
  return { impl, calls };
}

test('read actions are cached; any write clears the cache', async () => {
  const f = countingFetch();
  const api = createApi({ url: 'u', fetchImpl: f.impl, getToken: () => 't' });
  await api.call('getPoolDetails', { poolId: 'p' });
  await api.call('getPoolDetails', { poolId: 'p' });
  assert.equal(f.calls.length, 1);
  await api.call('updatePool', { poolId: 'p', name: 'x' });
  await api.call('getPoolDetails', { poolId: 'p' });
  assert.equal(f.calls.length, 3);
});

test('two identical reads in flight share one request', async () => {
  const f = countingFetch();
  const api = createApi({ url: 'u', fetchImpl: f.impl, getToken: () => 't' });
  await Promise.all([api.call('getAttachment', { poolId: 'p', id: 'a' }), api.call('getAttachment', { poolId: 'p', id: 'a' })]);
  assert.equal(f.calls.length, 1);
});

test('onBusy reports pending requests', async () => {
  const f = countingFetch();
  const seen = [];
  const api = createApi({ url: 'u', fetchImpl: f.impl, getToken: () => 't', onBusy: (n) => seen.push(n) });
  await api.call('me');
  assert.deepEqual(seen, [1, 0]);
});
