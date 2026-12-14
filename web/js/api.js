import { APP_VERSION } from './version.js';

export class ApiError extends Error {
  constructor(code, message) {
    super(message || code);
    this.code = code;
  }
}

// Lectures sans effet de bord : mises en cache le temps de la session (TTL), partagées si déjà en cours.
const READS = { getPoolDetails: 120000, listProducts: 120000, listEquipmentHistory: 120000, getAttachment: Infinity };

/** Client du serveur Apps Script. */
export function createApi({ url, fetchImpl = (...a) => fetch(...a), getToken, onAuthError = () => {}, onUpdateRequired = () => {}, onBusy = () => {}, now = () => Date.now() }) {
  const cache = new Map();
  let pending = 0;
  async function send(action, payload) {
    let res;
    onBusy(++pending);
    try {
      const r = await fetchImpl(url, {
        method: 'POST',
        // text/plain évite la requête préalable CORS, qu'Apps Script ne gère pas.
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, payload, idToken: getToken(), clientVersion: APP_VERSION }),
      });
      res = await r.json();
    } catch {
      throw new ApiError('NETWORK', 'Connexion impossible');
    } finally {
      onBusy(--pending);
    }
    if (res.serverVersion) api.serverVersion = res.serverVersion;
    if (res.ok) return res.data;
    const err = new ApiError(res.error?.code || 'INTERNAL', res.error?.message);
    if (err.code === 'UNAUTHENTICATED') onAuthError();
    if (err.code === 'UPDATE_REQUIRED') onUpdateRequired();
    throw err;
  }
  const api = {
    serverVersion: null,
    clearCache() { cache.clear(); },
    call(action, payload = null) {
      const ttl = READS[action];
      if (!ttl) {
        // Écriture (ou « me ») : on vide le cache, les données ont pu changer.
        if (action !== 'me' && action !== 'version') cache.clear();
        return send(action, payload);
      }
      const key = action + ':' + JSON.stringify(payload);
      const hit = cache.get(key);
      if (hit && now() - hit.at < ttl) return hit.promise;
      const promise = send(action, payload);
      cache.set(key, { at: now(), promise });
      promise.catch(() => { if (cache.get(key)?.promise === promise) cache.delete(key); });
      return promise;
    },
  };
  return api;
}
