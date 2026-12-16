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

test('offline: a write that fails for lack of network is queued, then sent in order when back online', async () => {
  const { createQueue, QUEUEABLE } = await import('../../web/js/offline.js');
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  let online = false;
  const sent = [];
  const states = [];
  const fetchImpl = async (url, o) => {
    if (!online) throw new TypeError('Failed to fetch');
    const b = JSON.parse(o.body);
    sent.push(b.action);
    if (b.payload?.bad) return { json: async () => ({ ok: false, error: { code: 'VALIDATION', message: 'Valeur refusée' } }) };
    return { json: async () => ({ ok: true, data: { id: 'x' } }) };
  };
  let api;
  const queue = createQueue({ storage, send: (a, p) => api.send(a, p), onChange: (s) => states.push(s) });
  api = createApi({ url: 'https://srv', fetchImpl, getToken: () => 'tok', queue, queueable: QUEUEABLE });
  const r = await api.call('addTreatment', { poolId: 'p', treatment: { product_id: 'a', quantity: 1, unit: 'L' } });
  assert.equal(r.queued, true);
  assert.equal(r.saved, true);
  await api.call('addMeasurement', { poolId: 'p', measurement: { values: { ph: 7.2 } }, bad: true });
  await api.call('addMaintenance', { poolId: 'p', maintenance: { type: 'filter_wash' } });
  await assert.rejects(api.call('updatePool', { poolId: 'p', name: 'x' }), (e) => e.code === 'NETWORK');
  assert.equal(queue.pending(), 3);
  assert.equal(JSON.parse(store.get('pm.queue'))[0].payload.treatment.confirm, true);
  assert.equal(await queue.flush(), 0); // toujours hors ligne : rien ne part, rien n'est perdu
  assert.equal(queue.pending(), 3);
  online = true;
  assert.equal(await queue.flush(), 2);
  assert.equal(JSON.stringify(sent), JSON.stringify(['addTreatment', 'addMeasurement', 'addMaintenance']));
  assert.equal(queue.pending(), 0);
  assert.equal(states.at(-1).failed[0].message, 'Valeur refusée');
});

test('offline: a read falls back to the last known answer', async () => {
  let online = true;
  const fetchImpl = async () => { if (!online) throw new TypeError('Failed to fetch'); return { json: async () => ({ ok: true, data: { n: 1 } }) }; };
  let t = 0;
  const api = createApi({ url: 'https://srv', fetchImpl, getToken: () => 'tok', now: () => t });
  assert.equal((await api.call('getPoolDetails', { poolId: 'p' })).n, 1);
  online = false;
  t = 10 * 60000; // cache périmé
  assert.equal((await api.call('getPoolDetails', { poolId: 'p' })).n, 1);
  api.clearCache();
  await assert.rejects(api.call('getPoolDetails', { poolId: 'p' }), (e) => e.code === 'NETWORK');
});

test('offline: passing server errors keep the entry; date, request id and author are kept', async () => {
  const { createQueue, QUEUEABLE } = await import('../../web/js/offline.js');
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  let mode = 'offline';
  let who = 'a@gmail.com';
  const bodies = [];
  const fetchImpl = async (url, o) => {
    if (mode === 'offline') throw new TypeError('Failed to fetch');
    const b = JSON.parse(o.body);
    bodies.push(b);
    if (mode === 'busy') return { json: async () => ({ ok: false, error: { code: 'INTERNAL', message: 'Serveur occupé' } }) };
    if (mode === 'update') return { json: async () => ({ ok: false, error: { code: 'UPDATE_REQUIRED' } }) };
    return { json: async () => ({ ok: true, data: { id: 'x' } }) };
  };
  let api;
  const queue = createQueue({ storage, send: (a, p) => api.send(a, p), user: () => who, now: () => Date.parse('2026-12-16T08:00:00Z'), locks: null });
  api = createApi({ url: 'https://srv', fetchImpl, getToken: () => 'tok', queue, queueable: QUEUEABLE });
  await api.call('addMeasurement', { poolId: 'p', measurement: { values: { ph: 7.2 } } });
  await api.call('completeTask', { poolId: 'p', id: 't1' });
  const q = JSON.parse(store.get('pm.queue'));
  assert.equal(q[0].payload.measurement.taken_at, '2026-12-16T08:00:00.000Z');
  assert.equal(q[1].payload.taken_at, '2026-12-16T08:00:00.000Z');
  assert.ok(q[0].payload.request_id && q[0].payload.request_id !== q[1].payload.request_id);
  mode = 'busy';
  assert.equal(await queue.flush(), 0);
  mode = 'update';
  assert.equal(await queue.flush(), 0);
  assert.equal(queue.pending(), 2); // rien de perdu
  // Une autre personne sur le même appareil n'envoie pas les saisies de la première.
  who = 'b@gmail.com';
  mode = 'ok';
  bodies.length = 0;
  assert.equal(queue.pending(), 0);
  assert.equal(await queue.flush(), 0);
  assert.equal(bodies.length, 0);
  who = 'a@gmail.com';
  // En ligne avec des saisies en attente : la nouvelle passe derrière elles.
  await api.call('addMaintenance', { poolId: 'p', maintenance: { type: 'filter_wash' } });
  await queue.flush();
  assert.equal(JSON.stringify(bodies.map((b) => b.action)), JSON.stringify(['addMeasurement', 'completeTask', 'addMaintenance']));
  assert.equal(bodies[0].payload.request_id, q[0].payload.request_id);
  assert.equal(queue.pending(), 0);
});
