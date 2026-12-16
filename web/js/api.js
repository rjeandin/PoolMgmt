import { APP_VERSION } from './version.js';
import { requestId } from './offline.js';

export class ApiError extends Error {
  constructor(code, message) {
    super(message || code);
    this.code = code;
  }
}

// Lectures sans effet de bord : mises en cache le temps de la session (TTL), partagées si déjà en cours.
const READS = { getPoolDetails: 120000, listProducts: 120000, listEquipmentHistory: 120000, getAttachment: Infinity };

/** Client du serveur Apps Script. */
export function createApi({ url, fetchImpl = (...a) => fetch(...a), getToken, onAuthError = () => {}, onUpdateRequired = () => {}, onBusy = () => {}, now = () => Date.now(), queue = null, queueable = [] }) {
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
    if (!res || typeof res !== 'object') throw new ApiError('NETWORK', 'Réponse illisible');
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
    /** Envoi direct, sans file d'attente ni cache (utilisé pour vider la file). */
    send: (action, payload) => send(action, payload),
    call(action, payload = null) {
      const ttl = READS[action];
      if (!ttl) {
        // Écriture (ou « me ») : on vide le cache, les données ont pu changer.
        // On périme les lectures (sans les effacer : hors réseau, la dernière réponse sert encore).
        if (action !== 'me' && action !== 'version') cache.forEach((e) => { e.at = -Infinity; });
        // Pas de réseau : la saisie attend sur l'appareil (si une file est branchée).
        if (queue && queueable.includes(action)) {
          // Identifiant de saisie : si la réponse se perd après l'enregistrement, le renvoi ne crée pas de doublon.
          const p = { ...(payload || {}), request_id: (payload && payload.request_id) || requestId() };
          // Des saisies attendent déjà : celle-ci passe derrière elles, pour garder l'ordre.
          if (queue.pending()) { const r = queue.add(action, p); queue.flush(); return Promise.resolve(r); }
          return send(action, p).catch((e) => { if (e.code === 'NETWORK') return queue.add(action, p); throw e; });
        }
        return send(action, payload);
      }
      const key = action + ':' + JSON.stringify(payload);
      const hit = cache.get(key);
      if (hit && now() - hit.at < ttl) return hit.promise;
      // Sans réseau, la dernière réponse connue sert encore (lecture seule).
      const stale = hit?.value;
      const promise = send(action, payload).then((v) => { const e = cache.get(key); if (e?.promise === promise) e.value = v; return v; },
        (e) => { if (e.code === 'NETWORK' && stale !== undefined) return stale; throw e; });
      cache.set(key, { at: now(), promise, value: stale });
      promise.catch(() => { if (cache.get(key)?.promise === promise) cache.delete(key); });
      return promise;
    },
  };
  return api;
}
