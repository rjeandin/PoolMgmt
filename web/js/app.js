import { API_URL, GOOGLE_CLIENT_ID } from './config.js';
import { APP_VERSION } from './version.js';
import { createApi } from './api.js';
import { createQueue, QUEUEABLE } from './offline.js';
import { getToken, clearToken, signOut } from './auth.js';
import { html, mount, bind } from './dom.js';
import { icon, themeOf } from './icons.js';
import { moreView } from './views/more.js';
import { loginView } from './views/login.js';
import { accessView } from './views/access.js';
import { poolsView, poolHomeView } from './views/pools.js';
import { membersView } from './views/members.js';
import { adminView } from './views/admin.js';
import { aboutView, applyFontScale } from './views/about.js';
import { settingsView } from './views/settings.js';
import { measureView } from './views/measure.js';
import { stockView } from './views/stock.js';
import { quickView } from './views/quick.js';
import { restartView } from './views/restart.js';
import { searchView } from './views/search.js';
import { homeCfgView } from './views/homecfg.js';
import { notifsView } from './views/notifs.js';
import { clearBadge, repairPush } from './push.js';
import { reportView } from './views/report.js';
import { historyView } from './views/history.js';
import { journalView, treatmentView, maintenanceView } from './views/journal.js';

applyFontScale(Number(localStorage.getItem('pm.fontScale')) || 100);
const main = document.getElementById('app');
const nav = document.getElementById('nav');
const tabbar = document.getElementById('tabbar');
const poolHead = document.getElementById('pool-head');
const VIEWS = { login: loginView, access: accessView, pools: poolsView, pool: poolHomeView, members: membersView, settings: settingsView, measure: measureView, history: historyView, journal: journalView, treatment: treatmentView, maintenance: maintenanceView, admin: adminView, about: aboutView, more: moreView, stock: stockView, quick: quickView, restart: restartView, search: searchView, homecfg: homeCfgView, report: reportView, notifs: notifsView };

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
    // Saisies sans réseau : gardées sur l'appareil (voir offline.js).
    queue: { add: (action, payload) => offlineQueue.add(action, payload), pending: () => offlineQueue.pending(), flush: () => flushQueue() },
    queueable: QUEUEABLE,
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
    if (app.state.me?.email) localStorage.setItem('pm.lastUser', app.state.me.email);
    if (offlineQueue.pending()) flushQueue(); else offlineQueue.refresh();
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
const TAB_OF = { pool: 'pool', settings: 'settings', members: 'settings', measure: 'add', treatment: 'add', maintenance: 'add', quick: 'add',
  history: 'history', journal: 'history', stock: 'stock', restart: 'pool', report: 'history' };
const NO_TABBAR = ['login', 'access', 'pools'];

app.logout = async () => { localStorage.removeItem('pm.lastUser'); await signOut(app.authOptions); app.api.clearCache(); app.state.me = null; app.go('login'); };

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
  nav.hidden = !me || !getToken();
  if (nav.hidden) mount(nav, html``);
  else if (withTabs) {
    // Réglages de l'application (texte, agenda, admin, autres piscines, déconnexion) : icône ⚙.
    mount(nav, html`<button data-on="click:search" aria-label="Rechercher dans l'application" ${view === 'search' ? html`aria-current="page"` : ''}>${icon('search', 18)}</button>
      <button data-on="click:more" aria-label="Réglages de l'application" ${view === 'more' || view === 'about' || view === 'admin' || view === 'homecfg' || view === 'notifs' ? html`aria-current="page"` : ''}>${icon('gear', 18)}</button>`);
    bind(nav, { search: () => app.go('search', { poolId: app.state.poolId }), more: () => app.go('more', { poolId: app.state.poolId }) });
  } else {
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
  mount(tabbar, html`${tab('pool', 'home', 'Accueil')}${tab('settings', 'pools', 'Piscine')}
    ${canWrite ? html`<button class="fab ${active === 'add' ? 'active' : ''}" data-on="click:add" aria-haspopup="dialog" ${active === 'add' ? html`aria-current="page"` : ''}><span class="fab-in">${icon('plus', 28)}</span><span class="lbl">Ajouter</span></button>` : ''}
    ${tab('history', 'chart', 'Historique')}${tab('stock', 'flask', 'Stock')}`);
  bind(tabbar, { t: (e, n) => app.go(n.dataset.v, { poolId: app.state.poolId }), add: () => openAddSheet() });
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

/** File des saisies faites sans réseau, et son bandeau. */
const queueBanner = document.getElementById('queue-banner');
const offlineQueue = createQueue({
  storage: localStorage,
  send: (action, payload) => app.api.send(action, payload),
  // Chaque saisie gardée n'est renvoyée que pour la personne qui l'a faite.
  user: () => app.state.me?.email || localStorage.getItem('pm.lastUser') || '',
  onChange: ({ pending, failed }) => {
    queueBanner.hidden = !pending && !failed.length;
    mount(queueBanner, html`${pending ? html`<span>📶 ${pending} saisie(s) en attente d'envoi, gardée(s) sur cet appareil.</span><button data-on="click:flush">Envoyer maintenant</button>` : ''}
      ${failed.length ? html`<span>${failed.length} saisie(s) refusée(s) par le serveur : ${failed.map((f) => f.message).join(' ; ')}</span><button data-on="click:ok">OK</button>` : ''}`);
    bind(queueBanner, { flush: () => flushQueue(), ok: () => offlineQueue.clearFailed() });
  },
});
/** Vide la file ; les écrans relisent ensuite le serveur (les saisies envoyées y figurent). */
function flushQueue() {
  return offlineQueue.flush().then((n) => { if (n) app.api.clearCache(); return n; }, () => 0);
}
window.addEventListener('online', () => { if (offlineQueue.pending() && getToken()) flushQueue(); });
setInterval(() => { if (offlineQueue.pending() && getToken() && navigator.onLine !== false) flushQueue(); }, 60000);

async function start() {
  // Réseau d'abord, copie locale en secours : la page s'ouvre même avec un réseau faible au bord du bassin.
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  if (offlineQueue.pending()) offlineQueue.clearFailed(); // affiche le bandeau des saisies en attente
  renderFooter();
  if (!API_URL || !GOOGLE_CLIENT_ID) {
    mount(main, html`<section class="card"><h1>Configuration requise</h1><p>Renseignez <code>web/js/config.js</code> (voir le README).</p></section>`);
    return;
  }
  app.api.call('version').then(renderFooter, () => {});
  // Raccourci de l'icône (Android) ou lien direct : ?go=measure ou ?go=quick ouvre la saisie de la piscine courante.
  const go = new URLSearchParams(location.search).get('go');
  if (go) history.replaceState(null, '', location.pathname);
  clearBadge();
  await app.boot();
  if (app.state.me) repairPush(app.api);
  if ((go === 'measure' || go === 'quick') && app.state.poolId) app.go(go, { poolId: app.state.poolId });
}
// Revenir dans l'application : les alertes sont vues, la pastille de l'icône s'efface.
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') clearBadge(); });

start();

/** Feuille du bouton ＋ : mesure, bandelettes, traitement, entretien. */
let closeAddSheet = null;
function openAddSheet() {
  closeAddSheet?.();
  const poolId = app.state.poolId;
  const back = document.createElement('div');
  back.className = 'sheet-back';
  const opt = (v, ic, color, label, sub, mode = '') => html`<li><button data-on="click:pick" data-v="${v}" data-mode="${mode}" aria-label="${label}">
    <span class="lm-icon t-${themeOf(ic)}">${icon(ic, 20)}</span><span class="lm-text">${label}<small>${sub}</small></span><span class="lm-chev">${icon('chev', 18)}</span></button></li>`;
  mount(back, html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-t"><h2 id="sheet-t">Ajouter</h2>
    <ul class="list-menu">
      ${opt('quick', 'sparkle', 'teal', 'Saisie rapide', 'Une phrase : « pH 7,3 eau 26° ajout 1 L oxygène actif »')}
      ${opt('measure', 'drop', 'teal', 'Mesure', 'Saisie, photo d\'analyseur (SpinTouch…), sonde')}
      ${opt('measure', 'clipboard', 'teal', 'Bandelettes', 'Choisir les couleurs lues sur la bandelette', 'strip')}
      ${opt('treatment', 'flask', 'orange', 'Traitement', 'Produit ajouté et quantité')}
      ${opt('maintenance', 'wrench', 'grey', 'Entretien', 'Filtre, robot, bâche, abri, nettoyage…')}
    </ul><button class="ghost block" data-on="click:close">Annuler</button></div>`);
  // Fenêtre modale : le reste de la page est inerte, Tab reste dans la feuille.
  const behind = [document.getElementById('app'), tabbar, document.querySelector('header')].filter(Boolean);
  behind.forEach((n) => n.setAttribute('inert', ''));
  const close = () => {
    back.remove(); document.removeEventListener('keydown', onKey);
    behind.forEach((n) => n.removeAttribute('inert'));
    closeAddSheet = null;
    tabbar.querySelector('.fab')?.focus();
  };
  closeAddSheet = close;
  const onKey = (e) => {
    if (e.key === 'Escape') return close();
    if (e.key !== 'Tab') return;
    const f = [...back.querySelectorAll('button')];
    const i = f.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
  };
  back.addEventListener('click', (e) => { if (e.target === back) close(); });
  document.addEventListener('keydown', onKey);
  bind(back, {
    pick: (e, n) => { close(); app.go(n.dataset.v, { poolId, ...(n.dataset.mode ? { mode: n.dataset.mode } : {}) }); },
    close,
  });
  document.body.append(back);
  back.querySelector('button')?.focus();
}
