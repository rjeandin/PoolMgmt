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
