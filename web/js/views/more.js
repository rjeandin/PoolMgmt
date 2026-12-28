// Réglages de l'application (icône ⚙ de l'en-tête) : ce qui ne dépend pas d'une piscine.
import { html, mount, bind } from '../dom.js';
import { icon, themeOf } from '../icons.js';
import { APP_VERSION } from '../version.js';

const item = (key, ic, color, label, sub) => html`<li><button data-on="click:go" data-v="${key}" aria-label="${label}" aria-describedby="${sub ? `lm-${key}` : ''}">
  <span class="lm-icon t-${themeOf(ic)}">${icon(ic, 20)}</span>
  <span class="lm-text">${label}${sub ? html`<small id="lm-${key}">${sub}</small>` : ''}</span><span class="lm-chev">${icon('chev', 18)}</span></button></li>`;

export function moreView(el, app, { poolId } = {}) {
  const me = app.state.me;
  const pool = me.pools.find((p) => p.id === (poolId || app.state.poolId));
  mount(el, html`${pool ? html`<button class="back" data-on="click:back">‹ ${pool.name}</button>` : ''}<h1>Réglages</h1>
    <p class="section-title">Application</p>
    <ul class="list-menu">
      ${item('pools', 'pools', '', 'Mes piscines', me.pools.length > 1 ? `${me.pools.length} piscines : changer, vue d'ensemble, créer` : 'Vue d\'ensemble, créer une piscine')}
      ${pool ? item('homecfg', 'home', 'teal', 'Personnaliser l\'accueil', 'Cartes affichées, repliées ou masquées, et leur ordre') : ''}
      ${item('notifs', 'bell', 'orange', 'Alertes et notifications', 'E-mail, téléphone, agenda : quoi, comment, quand')}
      ${item('about', 'help', 'grey', 'Affichage, agenda et aide', 'Taille du texte, lien d\'agenda, versions')}
      ${me.isOwner ? item('admin', 'shield', 'red', 'Admin', 'Comptes, IA, sauvegardes') : ''}
      <li><button data-on="click:logout" aria-label="Se déconnecter"><span class="lm-icon t-${themeOf('logout')}">${icon('logout', 20)}</span><span class="lm-text">Se déconnecter<small>${me.email}</small></span></button></li>
    </ul>
    <p class="muted small">Les réglages de la piscine (bassin, équipements, traitement, produits, membres…) sont dans l'onglet <strong>Piscine</strong>.</p>
    <p class="muted small" style="text-align:center">PoolMgmt ${APP_VERSION}</p>`);
  bind(el, {
    go: (e, n) => app.go(n.dataset.v, { poolId: pool?.id }),
    back: () => app.go('pool', { poolId: pool.id }),
    logout: () => app.logout(),
  });
}
