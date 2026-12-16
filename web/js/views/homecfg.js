// « Personnaliser l'accueil » (⚙) : cartes affichées, repliées ou masquées, et leur ordre. Réglage gardé sur cet appareil.
import { html, mount, bind } from '../dom.js';
import { CARDS, STATES, homeLayout, loadPrefs, savePrefs } from '../homelayout.js';

export function homeCfgView(el, app, { poolId } = {}) {
  const pool = app.state.me?.pools.find((p) => p.id === (poolId || app.state.poolId));
  const season = pool?.season_state || 'in_service';
  let prefs = loadPrefs();
  const draw = (focus) => {
    const lay = homeLayout(season, prefs);
    mount(el, html`<button class="back" data-on="click:back">‹ Réglages</button>
      <h1>Personnaliser l'accueil</h1>
      <p class="muted">Choisissez les cartes de l'accueil et leur ordre. Les cartes « repliées » sont regroupées en bas, sous « Plus d'informations ». Ce réglage reste sur cet appareil.</p>
      <ol class="home-cfg">${lay.order.map((k, i) => html`<li>
        <span class="grow"><strong>${CARDS[k]}</strong></span>
        <select aria-label="${CARDS[k]} : affichage" data-on="change:state" data-k="${k}">${Object.entries(STATES).map(([s, l]) => html`<option value="${s}" ${lay.state[k] === s ? 'selected' : ''}>${l}</option>`)}</select>
        <button type="button" class="ghost small" aria-label="Monter ${CARDS[k]}" data-on="click:up" data-i="${i}" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button type="button" class="ghost small" aria-label="Descendre ${CARDS[k]}" data-on="click:down" data-i="${i}" ${i === lay.order.length - 1 ? 'disabled' : ''}>↓</button>
      </li>`)}</ol>
      <button type="button" class="secondary" data-on="click:reset">Revenir à l'accueil par défaut (selon la saison)</button>`);
    bind(el, handlers);
    if (focus) el.querySelector(focus)?.focus();
  };
  const move = (i, d) => {
    const order = homeLayout(season, prefs).order.slice();
    const j = i + d;
    if (j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    prefs = { ...prefs, order };
    savePrefs(prefs);
    // Garder le focus sur le même bouton de la carte déplacée.
    draw(`[data-on="click:${d < 0 ? 'up' : 'down'}"][data-i="${j}"]`);
  };
  const handlers = {
    back: () => app.go('more', { poolId: pool?.id }),
    state: (e, n) => { prefs = { ...prefs, state: { ...(prefs.state || {}), [n.dataset.k]: n.value } }; savePrefs(prefs); draw(`select[data-k="${n.dataset.k}"]`); },
    up: (e, n) => move(Number(n.dataset.i), -1),
    down: (e, n) => move(Number(n.dataset.i), 1),
    reset: () => { prefs = {}; savePrefs(prefs); draw(); },
  };
  draw();
}
