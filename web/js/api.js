import { APP_VERSION } from './version.js';

export class ApiError extends Error {
  constructor(code, message) {
    super(message || code);
    this.code = code;
  }
}

/** Client du serveur Apps Script. */
export function createApi({ url, fetchImpl = (...a) => fetch(...a), getToken, onAuthError = () => {}, onUpdateRequired = () => {} }) {
  const api = {
    serverVersion: null,
    async call(action, payload = null) {
      let res;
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
      }
      if (res.serverVersion) api.serverVersion = res.serverVersion;
      if (res.ok) return res.data;
      const err = new ApiError(res.error?.code || 'INTERNAL', res.error?.message);
      if (err.code === 'UNAUTHENTICATED') onAuthError();
      if (err.code === 'UPDATE_REQUIRED') onUpdateRequired();
      throw err;
    },
  };
  return api;
}
