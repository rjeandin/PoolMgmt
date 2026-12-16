// Écran « Rechercher » : trouver un écran ou un réglage par mots-clés.
import { html, mount, bind } from '../dom.js';
import { icon } from '../icons.js';
import { buildIndex, searchItems } from '../search.js';

const SUGGEST = ['Ajouter une mesure', 'Remise en service guidée', 'Noter un traitement', 'Stock de produits', 'Équipements et traitement', 'Membres'];

export async function searchView(el, app, { poolId, q = '' }) {
  const me = app.state.me;
  let d = null;
  try { d = await app.api.call('getPoolDetails', { poolId }); } catch { /* recherche sans les produits ni les tâches */ }
  const items = buildIndex({ role: d?.role || 'reader', isOwner: !!me?.isOwner, products: d?.products, tasks: d?.tasks });
  mount(el, html`<button class="back" data-on="click:back">‹ Accueil</button>
    <h1>Rechercher</h1>
    <form role="search" data-on="submit:first" class="search-form">
      <input type="search" id="s-q" aria-label="Que cherchez-vous ?" placeholder="Ex. : bâche, heures creuses, inviter, iopool…" value="${q}" autocomplete="off" enterkeyhint="search" data-on="input:type">
    </form>
    <p id="s-count" class="muted small" aria-live="polite"></p>
    <ul class="list-menu" id="s-res"></ul>`);
  const res = el.querySelector('#s-res');
  let shown = [];
  const open = (it) => app.go(it.view, { poolId, ...it.params });
  const render = () => {
    const query = el.querySelector('#s-q').value;
    shown = query.trim() ? searchItems(query, items) : SUGGEST.map((t) => items.find((x) => x.title === t)).filter(Boolean);
    el.querySelector('#s-count').textContent = !query.trim() ? 'Suggestions' : shown.length ? `${shown.length} résultat(s)` : 'Aucun résultat : essayez un autre mot (par exemple « filtre », « chlore », « agenda »).';
    mount(res, html`${shown.map((it, i) => html`<li><button data-on="click:go" data-i="${i}" aria-label="${it.title}" aria-describedby="s-sub-${i}">
      <span class="lm-text">${it.title}<small id="s-sub-${i}">${it.sub}</small></span><span class="lm-chev">${icon('chev', 18)}</span></button></li>`)}`);
    bind(res, { go: (e, n) => open(shown[Number(n.dataset.i)]) });
  };
  bind(el, {
    back: () => app.go('pool', { poolId }),
    type: render,
    first: () => { if (shown[0]) open(shown[0]); },
  });
  render();
  el.querySelector('#s-q').focus();
}
