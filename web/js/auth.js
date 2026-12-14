// Connexion Google (Google Identity Services). Le jeton d'identité vit dans sessionStorage.
const KEY = 'pm.idToken';

export const getToken = () => sessionStorage.getItem(KEY);
export const clearToken = () => sessionStorage.removeItem(KEY);

function whenGisReady(timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    (function wait() {
      if (window.google?.accounts?.id) return resolve(window.google.accounts.id);
      if (Date.now() - t0 > timeoutMs) return reject(new Error('Google Identity Services indisponible'));
      setTimeout(wait, 50);
    })();
  });
}

let initialized = false;

/** Prépare la connexion Google ; onToken(jeton) est appelé à chaque connexion. */
export async function initAuth({ clientId, onToken }) {
  const gis = await whenGisReady();
  if (!initialized) {
    gis.initialize({
      client_id: clientId,
      auto_select: true,
      callback: (resp) => { sessionStorage.setItem(KEY, resp.credential); onToken(resp.credential); },
    });
    initialized = true;
  }
  return gis;
}

export async function renderLoginButton(el, opts) {
  const gis = await initAuth(opts);
  gis.renderButton(el, { theme: 'filled_blue', size: 'large', text: 'signin_with', locale: 'fr' });
  gis.prompt();
}

export async function signOut(opts) {
  clearToken();
  try { (await initAuth(opts)).disableAutoSelect(); } catch { /* GIS absent */ }
}
