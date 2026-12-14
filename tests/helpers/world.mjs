// Monde de test : store migré en mémoire, horloge réglable, e-mails capturés.
import { loadGas } from './gas-loader.mjs';

export const OWNER = 'owner@gmail.com';

export function world(start = '2026-12-14T10:00:00Z') {
  const g = loadGas();
  const store = new g.MemoryStore();
  const clock = { t: new Date(start) };
  const mails = [];
  const base = {
    store,
    now: () => new Date(clock.t),
    uuid: () => g.uuid(),
    mailer: { send: (m) => mails.push(m) },
    config: { ownerEmail: OWNER, appUrl: 'https://app.example', clientId: 'client-1' },
    backup: () => {},
  };
  g.migrate(store, base);
  const as = (email) => ({ ...base, actor: email });
  const days = (n) => { clock.t = new Date(clock.t.getTime() + n * 86400000); };
  return { g, store, clock, mails, as, days };
}

export const codeIs = (code) => (e) => e.code === code;
