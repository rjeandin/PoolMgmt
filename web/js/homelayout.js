// Accueil : ordre des cartes selon la saison, et réglages personnels (gardés sur l'appareil).

export const CARDS = {
  health: 'Santé de l\'eau',
  now: 'À faire maintenant',
  follow: 'Suivi après traitement',
  season: 'Remise en service',
  values: 'Valeurs',
  tasks: 'Tâches',
  cover: 'Bâche et abri',
  wx: 'Météo',
  filt: 'Filtration',
  wtemp: 'Température prévue',
  advice: 'Conseils',
  algae: 'Risque d\'algues',
  taylor: 'Équilibre de l\'eau (balance de Taylor)',
  chlore: 'Efficacité du chlore',
};
export const STATES = { show: 'Affichée', fold: 'Repliée', hide: 'Masquée' };

const SUMMER = { order: ['health', 'now', 'follow', 'values', 'tasks', 'cover', 'wx', 'filt', 'advice', 'wtemp', 'algae', 'taylor', 'chlore', 'season'],
  fold: ['wtemp', 'algae', 'taylor', 'chlore'] };
const WINTER = { order: ['health', 'season', 'now', 'values', 'tasks', 'cover', 'follow', 'advice', 'wx', 'filt', 'wtemp', 'algae', 'taylor', 'chlore'],
  fold: ['advice', 'wx', 'filt', 'wtemp', 'algae', 'taylor', 'chlore'] };

const KEY = 'pm.home';
export function loadPrefs(storage = globalThis.localStorage) {
  try { const p = JSON.parse(storage?.getItem(KEY) || 'null'); return p && typeof p === 'object' ? p : {}; } catch { return {}; }
}
export function savePrefs(p, storage = globalThis.localStorage) {
  try { if (!p || (!p.order && !Object.keys(p.state || {}).length)) storage.removeItem(KEY); else storage.setItem(KEY, JSON.stringify(p)); } catch { /* stockage indisponible */ }
}

/** Défaut de la saison, puis réglages personnels : { order, state: {carte: 'show'|'fold'|'hide'} }. */
export function homeLayout(season, prefs = {}) {
  // Remise en route : la carte de saison (et le guide) juste après la santé de l'eau.
  const RESTART = { order: ['health', 'season', ...SUMMER.order.filter((k) => k !== 'health' && k !== 'season')], fold: SUMMER.fold };
  const base = season === 'winter' || season === 'winter_active' ? WINTER : season === 'restart' ? RESTART : SUMMER;
  const known = Object.keys(CARDS);
  const custom = Array.isArray(prefs.order) ? prefs.order.filter((k) => known.includes(k)) : [];
  const order = [...new Set([...custom, ...base.order])];
  const state = (k) => (STATES[prefs.state?.[k]] ? prefs.state[k] : base.fold.includes(k) ? 'fold' : 'show');
  return { order, state: Object.fromEntries(order.map((k) => [k, state(k)])) };
}

/** Range les blocs [data-card] de root : affichés dans l'ordre, repliés dans « Plus d'informations », masqués cachés. */
export function arrangeHome(root, layout) {
  const box = root.querySelector('#home-cards');
  if (!box) return;
  const nodes = Object.fromEntries([...box.querySelectorAll('[data-card]')].map((n) => [n.dataset.card, n]));
  const details = document.createElement('details');
  details.className = 'card fold';
  details.innerHTML = '<summary>Plus d\'informations</summary>';
  for (const k of layout.order) {
    const n = nodes[k];
    if (!n) continue;
    const s = layout.state[k];
    // Masquée : gardée cachée dans la page, pour que les remplissages asynchrones trouvent toujours leur emplacement.
    n.hidden = s === 'hide';
    (s === 'fold' ? details : box).appendChild(n);
  }
  if (details.children.length > 1) box.appendChild(details);
}
