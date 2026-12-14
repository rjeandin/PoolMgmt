// Écran « Plus » : tout ce qui n'est pas dans la barre d'onglets.
import { html, mount, bind } from '../dom.js';
import { icon } from '../icons.js';
import { APP_VERSION } from '../version.js';

const item = (key, ic, color, label, sub) => html`<li><button data-on="click:go" data-v="${key}" aria-label="${label}" aria-describedby="${sub ? `lm-${key}` : ''}">
  <span class="lm-icon ${color}">${icon(ic, 20)}</span>
  <span class="lm-text">${label}${sub ? html`<small id="lm-${key}">${sub}</small>` : ''}</span><span class="lm-chev">${icon('chev', 18)}</span></button></li>`;

export function moreView(el, app, { poolId }) {
  const me = app.state.me;
  const pool = me.pools.find((p) => p.id === poolId);
  if (!pool) return app.go('pools');
  const ROLE = { admin: 'Admin', user: 'Utilisateur', reader: 'Lecture seule' };
  mount(el, html`<h1>Plus</h1>
    <p class="section-title">${pool.name} · ${ROLE[pool.role] || pool.role}</p>
    <ul class="list-menu">
      ${item('settings', 'gear', '', 'Paramètres', 'Bassin, équipements, produits, saison, tâches…')}
      ${item('members', 'users', 'teal', 'Membres', pool.role === 'admin' ? 'Inviter, changer les rôles' : 'Qui a accès à cette piscine')}
      ${item('treatment', 'flask', 'orange', '+ Traitement', 'Noter un produit ajouté')}
      ${item('maintenance', 'wrench', 'grey', '+ Entretien', 'Filtre, robot, nettoyage…')}
      ${me.pools.length > 1 ? item('pools', 'pools', '', 'Toutes les piscines', `${me.pools.length} piscines`) : ''}
    </ul>
    <p class="section-title">Application</p>
    <ul class="list-menu">
      ${me.isOwner ? item('admin', 'shield', 'red', 'Admin', 'Comptes, IA, sauvegardes') : ''}
      ${item('about', 'help', 'grey', 'Réglages et aide', 'Taille du texte, agenda, aide')}
      <li><button data-on="click:logout" aria-label="Se déconnecter"><span class="lm-icon grey">${icon('logout', 20)}</span><span class="lm-text">Se déconnecter<small>${me.email}</small></span></button></li>
    </ul>
    <p class="muted small" style="text-align:center">PoolMgmt ${APP_VERSION}</p>`);
  bind(el, {
    go: (e, n) => app.go(n.dataset.v, { poolId }),
    logout: () => app.logout(),
  });
}
