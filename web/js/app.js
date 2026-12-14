import { API_URL, GOOGLE_CLIENT_ID } from './config.js';
import { APP_VERSION } from './version.js';
import { createApi } from './api.js';
import { getToken, clearToken, signOut } from './auth.js';
import { html, mount, bind } from './dom.js';
import { icon } from './icons.js';
import { moreView } from './views/more.js';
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
const tabbar = document.getElementById('tabbar');
const poolHead = document.getElementById('pool-head');
const VIEWS = { login: loginView, access: accessView, pools: poolsView, pool: poolHomeView, members: membersView, settings: settingsView, measure: measureView, history: historyView, journal: journalView, treatment: treatmentView, maintenance: maintenanceView, admin: adminView, about: aboutView, more: moreView };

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
    app.state.view = view;
    renderNav();
    window.scrollTo?.(0, 0);
    // Chaque écran a son propre conteneur : un écran lent qui répond après
    // qu'on en a changé écrit dans un conteneur détaché, sans rien écraser.
    const host = document.createElement('div');
    main.replaceChildren(host);
    try { await VIEWS[view](host, app, params); } catch (e) { if (host.isConnected) app.fail(e); }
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
    renderNav(); // nom de la piscine à jour après un renommage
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

// Onglet actif selon l'écran affiché.
const TAB_OF = { pool: 'pool', journal: 'journal', treatment: 'journal', maintenance: 'journal', measure: 'measure', history: 'history',
  more: 'more', settings: 'more', members: 'more', admin: 'more', about: 'more' };
const NO_TABBAR = ['login', 'access', 'pools'];

app.logout = async () => { await signOut(app.authOptions); app.api.clearCache(); app.state.me = null; app.go('login'); };

/** En-tête (piscine courante) et barre d'onglets du bas ; menu du haut seulement hors piscine. */
function renderNav() {
  const me = app.state.me;
  const view = app.state.view;
  const approved = !!me && !!getToken() && me.account?.state === 'approved';
  const pool = approved ? me.pools.find((p) => p.id === app.state.poolId) : null;
  const withTabs = !!pool && !NO_TABBAR.includes(view);
  document.body.classList.toggle('has-tabbar', withTabs);
  tabbar.hidden = !withTabs;
  // En-tête : nom de la piscine, bouton pour changer s'il y en a plusieurs.
  if (withTabs && me.pools.length > 1) {
    mount(poolHead, html`<button class="pool-switch" data-on="click:pools" aria-label="Changer de piscine (actuelle : ${pool.name})">${pool.name} ▾</button>`);
  } else mount(poolHead, withTabs ? html`<span class="pool-name">${pool.name}</span>` : html``);
  bind(poolHead, { pools: () => app.go('pools') });
  // Menu du haut : seulement quand il n'y a pas de barre d'onglets (liste des piscines, demande d'accès).
  nav.hidden = !me || !getToken() || withTabs;
  if (nav.hidden) mount(nav, html``);
  else {
    mount(nav, html`${me.isOwner && approved ? html`<button data-on="click:admin">Admin</button>` : ''}
      <button data-on="click:about" aria-label="Réglages et aide">${icon('gear', 18)}</button>
      <button data-on="click:logout" aria-label="Déconnexion">${icon('logout', 18)}</button>`);
    bind(nav, { admin: () => app.go('admin'), about: () => app.go('about'), logout: app.logout });
  }
  if (!withTabs) { mount(tabbar, html``); return; }
  const active = TAB_OF[view];
  const canWrite = pool.role !== 'reader';
  const tab = (key, ic, label, extra = '') => html`<button class="${active === key ? 'active' : ''} ${extra}" data-on="click:t" data-v="${key}"
    ${active === key ? html`aria-current="page"` : ''}>${icon(ic, 24)}<span class="lbl">${label}</span></button>`;
  tabbar.style.gridTemplateColumns = `repeat(${canWrite ? 5 : 4}, 1fr)`;
  mount(tabbar, html`${tab('pool', 'home', 'Accueil')}${tab('journal', 'book', 'Journal')}
    ${canWrite ? html`<button class="fab ${active === 'measure' ? 'active' : ''}" data-on="click:t" data-v="measure" ${active === 'measure' ? html`aria-current="page"` : ''}><span class="fab-in">${icon('plus', 28)}</span><span class="lbl">Mesurer</span></button>` : ''}
    ${tab('history', 'chart', 'Historique')}${tab('more', 'more', 'Plus')}`);
  bind(tabbar, { t: (e, n) => app.go(n.dataset.v, { poolId: app.state.poolId }) });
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
