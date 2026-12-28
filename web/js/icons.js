// Petit jeu d'icônes en ligne (traits 2 px, couleur du texte). Décoratives : aria-hidden.
import { raw, html } from './dom.js';

const P = {
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5"/><path d="M8 7h7M8 11h7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chart: '<path d="M4 20V4"/><path d="M4 20h16"/><path d="m7 15 4-5 3 3 5-7"/>',
  more: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
  drop: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  filter: '<path d="M3 12a9 9 0 1 0 9-9"/><path d="M12 7v5l3 2"/><path d="M3 4v4h4"/>',
  task: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8 12 3 3 5-6"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6"/>',
  pools: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 13c2 0 2-1.5 4.5-1.5S9.5 13 12 13s2-1.5 4.5-1.5S19 13 21 13"/>',
  shield: '<path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7"/><path d="M12 17h.01"/>',
  logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l-5-5 5-5M5 12h11"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9.5" r="1.5"/><path d="m21 16-5-5-9 9"/>',
  clipboard: '<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="M9 11h6M9 15h4"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
  chev: '<path d="m9 5 7 7-7 7"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>',
  thermo: '<path d="M10 14V5a2 2 0 1 1 4 0v9a4 4 0 1 1-4 0z"/>',
  flask: '<path d="M9 3h6M10 3v6L4.5 19a1.5 1.5 0 0 0 1.3 2h12.4a1.5 1.5 0 0 0 1.3-2L14 9V3"/><path d="M7 15h10"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  snow: '<path d="M12 2v20M4.9 6l14.2 12M4.9 18 19.1 6"/>',
  probe: '<rect x="8" y="2" width="8" height="12" rx="3"/><path d="M12 14v4M8 22h8M10 6h4"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5"/><path d="M4 20h16"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h2M14 12h2M8 16h2M14 16h2"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  cover: '<path d="M3 9c3-2 6 2 9 0s6-2 9 0"/><circle cx="7" cy="14" r="1.6"/><circle cx="12" cy="15" r="1.6"/><circle cx="17" cy="14" r="1.6"/><path d="M3 19c3-2 6 2 9 0s6-2 9 0"/>',
  shelter: '<path d="M3 19a9 9 0 0 1 18 0"/><path d="M3 19h18"/><path d="M12 10v9M7.5 11.5l2 7.5M16.5 11.5l-2 7.5"/>',
  robot: '<rect x="4" y="7" width="16" height="11" rx="3"/><path d="M12 7V4"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><path d="M4 21h16"/>',
  heatpump: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="10" cy="12" r="4"/><path d="M10 8v8M6 12h8"/><path d="M17 9v6"/>',
  ph: '<path d="M5 19V7h3.5a2.5 2.5 0 0 1 0 5H5"/><path d="M14 7v12M20 7v12M14 13h6"/>',
  chlorine: '<path d="M10 3h4v4l3 3v10a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V10l3-3z"/><path d="M14 13.5a2.5 2.5 0 1 0 0 3"/>',
  cya: '<path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z"/><circle cx="12" cy="12" r="3"/>',
  phosphate: '<circle cx="12" cy="12" r="2.5"/><circle cx="12" cy="4.5" r="1.8"/><circle cx="12" cy="19.5" r="1.8"/><circle cx="4.5" cy="12" r="1.8"/><circle cx="19.5" cy="12" r="1.8"/><path d="M12 6.3v3.2M12 14.5v3.2M6.3 12h3.2M14.5 12h3.2"/>',
  jug: '<path d="M9 3h5v3l4 3v11a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V9l3-3z"/><path d="M6 13h12"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  euro: '<path d="M17 6.5A6.5 6.5 0 1 0 17 17.5"/><path d="M4 10h9M4 14h9"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  phone: '<rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M11 18h2"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  scale: '<path d="M12 4v16M6 20h12M5 7h14"/><path d="m5 7-3 6a3 3 0 0 0 6 0zM19 7l-3 6a3 3 0 0 0 6 0z"/>',
  algae: '<path d="M12 21c0-6-4-7-4-11s3-6 3-6"/><path d="M12 21c0-5 4-6 4-10s-2-5-2-5"/><path d="M6 21h12"/>',
  pin: '<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  upload: '<path d="M12 16V5M7 10l5-5 5 5"/><path d="M4 20h16"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M16 7l3 3M14 9l2 2"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 8v4l3 2"/>',
};

export const ICON_NAMES = Object.keys(P);

/** Icône SVG en ligne, ou rien si le nom est inconnu. */
export function icon(name, size = 22) {
  const d = P[name];
  if (!d) return raw('');
  return raw(`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`);
}

/** Thèmes de couleur des pastilles : une couleur dit le sujet, la même partout. */
export const THEMES = ['water', 'chem', 'sun', 'filt', 'task', 'risk', 'gear'];
const THEME_OF = {
  water: ['drop', 'thermo', 'pools', 'chart', 'home', 'plus', 'image', 'camera', 'clipboard', 'probe', 'cover', 'shelter', 'snow', 'book', 'history', 'calendar'],
  chem: ['flask', 'ph', 'chlorine', 'cya', 'phosphate', 'jug', 'target', 'scale', 'sparkle', 'calc'],
  sun: ['sun', 'bell', 'euro', 'bolt', 'mail', 'phone'],
  filt: ['filter', 'clock', 'heatpump', 'robot'],
  task: ['task', 'check', 'wrench', 'users', 'upload', 'download'],
  risk: ['alert', 'algae', 'trash', 'shield', 'logout', 'key'],
};
const THEME_MAP = Object.fromEntries(Object.entries(THEME_OF).flatMap(([t, ns]) => ns.map((n) => [n, t])));
export const themeOf = (name) => THEME_MAP[name] || 'gear';

/** Pastille colorée : icône blanche dans un carré arrondi de la couleur du thème (déduit du nom, ou imposé). */
export function badge(name, theme, size = 18) {
  if (!P[name]) return raw('');
  return raw(`<span class="ib t-${theme || themeOf(name)}" aria-hidden="true">${icon(name, size)}</span>`);
}

/** Pictogramme de chaque paramètre mesuré (tuiles de l'accueil, formulaires). */
export const PARAM_ICON = {
  ph: 'drop', fc: 'chlorine', temp: 'thermo', tc: 'chlorine', cya: 'cya', orp: 'bolt', ao: 'sparkle', ta: 'scale', ch: 'scale', th: 'scale',
  phos: 'phosphate', salt: 'flask', cu: 'flask', fe: 'flask', br: 'flask', turb: 'drop', cc: 'chlorine', lsi: 'scale',
};

/** Écran vide illustré : grande pastille pâle, une phrase, et éventuellement une action. */
export function emptyState(name, text, action = '') {
  return html`<div class="empty"><span class="empty-ic t-${themeOf(name)}" aria-hidden="true">${icon(name, 30)}</span><p>${text}</p>${action}</div>`;
}
