// Monde de test : store migré en mémoire, horloge réglable, e-mails capturés.
import { loadGas } from './gas-loader.mjs';
import nodeCrypto from 'node:crypto';

export const OWNER = 'owner@gmail.com';

export function world(start = '2026-12-14T10:00:00Z') {
  const g = loadGas();
  const store = new g.MemoryStore();
  const clock = { t: new Date(start) };
  const mails = [];
  const files = new Map();
  const sheets = new Map();
  const secrets = new Map();
  // Fournisseur IA simulé : http.handler(url, opts) → {status, text}
  const http = { calls: [], handler: () => ({ status: 500, text: '' }) };
  const base = {
    secrets: { get: (k) => (secrets.has(k) ? secrets.get(k) : null), set: (k, v) => secrets.set(k, String(v)), del: (k) => secrets.delete(k) },
    http: { fetch: (url, o = {}) => { http.calls.push({ url, ...o, body: o.payload ? JSON.parse(o.payload) : null }); return http.handler(url, o); } },
    withLock: (fn) => fn(),
    store,
    now: () => new Date(clock.t),
    uuid: () => g.uuid(),
    mailer: { send: (m) => mails.push(m) },
    crypto: {
      sha256: (b) => [...nodeCrypto.createHash('sha256').update(Buffer.from(b)).digest()],
      hmacSha256: (k, d) => [...nodeCrypto.createHmac('sha256', Buffer.from(k)).update(Buffer.from(d)).digest()],
      random: (n) => [...nodeCrypto.randomBytes(n)],
    },
    cache: (() => { const m = new Map(); return { get: (k) => (m.has(k) ? m.get(k) : null), put: (k, v) => m.set(k, v) }; })(),
    config: { ownerEmail: OWNER, appUrl: 'https://app.example', clientId: 'client-1' },
    backup: () => {},
    sheets: {
      create: (poolId, name) => { const id = 'ss' + sheets.size; sheets.set(id, { poolId, name, store: new g.MemoryStore() }); return id; },
      open: (id) => sheets.get(id).store,
    },
    files: {
      save: (poolId, name, mime, base64) => { const id = 'f' + files.size; files.set(id, { poolId, mime, base64 }); return id; },
      read: (id) => ({ mime: files.get(id).mime, base64: files.get(id).base64 }),
    },
  };
  g.migrate(store, base);
  const as = (email) => ({ ...base, actor: email });
  const days = (n) => { clock.t = new Date(clock.t.getTime() + n * 86400000); };
  return { g, store, clock, mails, files, sheets, secrets, http, as, days };
}

export const codeIs = (code) => (e) => e.code === code;
