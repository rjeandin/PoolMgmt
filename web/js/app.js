import { API_URL, GOOGLE_CLIENT_ID } from './config.js';
import { APP_VERSION } from './version.js';
import { createApi } from './api.js';
import { getToken, clearToken, signOut } from './auth.js';
import { html, mount, bind } from './dom.js';
import { loginView } from './views/login.js';
import { accessView } from './views/access.js';
import { poolsView, poolHomeView } from './views/pools.js';
import { membersView } from './views/members.js';
import { adminView } from './views/admin.js';
import { aboutView, applyFontScale } from './views/about.js';
import { settingsView } from './views/settings.js';
import { measureView } from './views/measure.js';
import { historyView } from './views/history.js';
import { journalView, treatmentView, maintenanceView } from './views/journal.js';

applyFontScale(Number(localStorage.getItem('pm.fontScale')) || 100);
const main = document.getElementById('app');
const nav = document.getElementById('nav');
const VIEWS = { login: loginView, access: accessView, pools: poolsView, pool: poolHomeView, members: membersView, settings: settingsView, measure: measureView, history: historyView, journal: journalView, treatment: treatmentView, maintenance: maintenanceView, admin: adminView, about: aboutView };

const app = {
  state: { me: null },
  authOptions: { clientId: GOOGLE_CLIENT_ID, onToken: () => { app.state.loggingIn = false; app.boot(app.state.poolId); } },
  api: createApi({
    url: API_URL,
    getToken,
    // Session expirée pendant n'importe quelle action : retour à la connexion, puis à la piscine courante.
    onAuthError: () => {
      clearToken();
      app.api.clearCache();
      app.state.me = null;
      if (!app.state.loggingIn) { app.state.loggingIn = true; app.go('login'); }
    },
    onUpdateRequired: showUpdateBanner,
    // Barre de progression en haut de l'écran tant qu'une requête est en cours.
    onBusy: (n) => document.documentElement.classList.toggle('busy', n > 0),
  }),

  async go(view, params = {}) {
    if (params.poolId) app.state.poolId = params.poolId;
    renderNav();
    try { await VIEWS[view](main, app, params); } catch (e) { app.fail(e); }
  },

  openPool(poolId) {
    localStorage.setItem('pm.lastPool', poolId);
    return app.go('pool', { poolId });
  },

  /** Recharge le profil puis affiche l'écran adapté. preferredPool : piscine à rouvrir. */
  async boot(preferredPool, navigate = true) {
    if (!getToken()) return app.go('login');
    try {
      app.state.me = await app.api.call('me');
    } catch (e) {
      if (e.code === 'UNAUTHENTICATED') return;
      return app.fail(e);
    }
    renderFooter();
    if (!navigate) return;
    const me = app.state.me;
    if (!me.account || me.account.state !== 'approved') return app.go('access');
    const want = preferredPool || localStorage.getItem('pm.lastPool');
    if (want && me.pools.some((p) => p.id === want)) return app.openPool(want);
    if (me.pools.length === 1) return app.openPool(me.pools[0].id);
    return app.go('pools');
  },

  fail(e) {
    if (e?.code === 'UNAUTHENTICATED') return;
    mount(main, html`<section class="card"><p class="error">${e?.message || 'Erreur'}</p>
      <button data-on="click:retry">Réessayer</button></section>`);
    bind(main, { retry: () => app.boot() });
  },
};

function renderNav() {
  const me = app.state.me;
  if (!me || !getToken()) { nav.innerHTML = ''; return; }
  const approved = me.account?.state === 'approved';
  mount(nav, html`${approved ? html`<button data-on="click:pools">Piscines</button>` : ''}
    ${me.isOwner ? html`<button data-on="click:admin">Admin</button>` : ''}
    <button data-on="click:about" aria-label="Réglages et aide">⚙︎</button>
    <button data-on="click:logout" aria-label="Déconnexion">Quitter</button>`);
  bind(nav, {
    pools: () => app.go('pools'),
    admin: () => app.go('admin'),
    about: () => app.go('about'),
    async logout() { await signOut(app.authOptions); app.api.clearCache(); app.state.me = null; app.go('login'); },
  });
}

/** a > b en SemVer ? */
const newer = (a, b) => {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};

function renderFooter() {
  document.getElementById('version').textContent = `Page v${APP_VERSION} · Serveur v${app.api.serverVersion || '?'}`;
  // Serveur plus récent que la page (copie gardée par le navigateur) : proposer de recharger.
  if (app.api.serverVersion && newer(app.api.serverVersion, APP_VERSION)) showUpdateBanner();
}

function showUpdateBanner() {
  const b = document.getElementById('banner');
  mount(b, html`<span>Nouvelle version disponible.</span><button data-on="click:reload">Recharger</button>`);
  bind(b, { reload: () => location.reload() });
  b.hidden = false;
}

async function start() {
  renderFooter();
  if (!API_URL || !GOOGLE_CLIENT_ID) {
    mount(main, html`<section class="card"><h1>Configuration requise</h1><p>Renseignez <code>web/js/config.js</code> (voir le README).</p></section>`);
    return;
  }
  app.api.call('version').then(renderFooter, () => {});
  await app.boot();
}

start();
