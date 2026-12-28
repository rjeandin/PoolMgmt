import { html, mount, bind, showError } from '../dom.js';
import { badge } from '../icons.js';
import { APP_VERSION } from '../version.js';
import { API_URL } from '../config.js';

export const FONT_SCALES = [90, 100, 115, 130];
export function applyFontScale(scale) {
  document.documentElement.style.fontSize = `${scale}%`;
}

export function aboutView(el, app) {
  const scale = Number(localStorage.getItem('pm.fontScale')) || 100;
  const approved = app.state.me?.account?.state === 'approved';
  mount(el, html`<button class="back" data-on="click:back">‹ ${app.state.poolId ? 'Retour à la piscine' : (app.state.me?.account?.state === 'approved' ? 'Mes piscines' : 'Retour')}</button><h1>Réglages et aide</h1>
    <section class="card"><h2>${badge('book')} Taille du texte</h2>
      <p class="muted">Réglage propre à cet appareil.</p>
      <div class="row">${FONT_SCALES.map((s, i) => html`<button class="${s === scale ? '' : 'secondary'}" aria-pressed="${s === scale}" data-on="click:font" data-s="${s}">${['A−', 'A', 'A+', 'A++'][i]}</button>`)}</div>
    </section>
    ${approved ? html`<section class="card"><h2>${badge('calendar')} Agenda</h2>
      <p>Ajoutez vos tâches de piscine à Google Agenda, au calendrier de l'iPhone ou à Outlook. L'agenda se met à jour tout seul (en général toutes les quelques heures).</p>
      <div id="cal"><button data-on="click:cal">Obtenir mon lien d'agenda</button></div>
      <p class="error" id="err"></p>
    </section>` : ''}
    <section class="card"><h2>${badge('help')} À propos</h2>
      <p>PoolMgmt – suivi de piscine. Page v${APP_VERSION} · Serveur v${app.api.serverVersion || '?'}</p>
      <p><a href="https://github.com/rjeandin/PoolMgmt/blob/main/CHANGELOG.md" target="_blank" rel="noopener">Journal des versions</a> · <a href="confidentialite.html">Règles de confidentialité</a></p>
    </section>`);
  const showLink = async (renew) => {
    const { token } = await app.api.call('getCalendarLink', { renew });
    const url = `${API_URL}?cal=${token}`;
    mount(el.querySelector('#cal'), html`<label for="cal-url">Lien d'abonnement (secret : ne le partagez pas)</label>
      <input id="cal-url" readonly value="${url}">
      <div class="row"><button data-on="click:copy">Copier</button><a class="button secondary" href="${url.replace(/^https:/, 'webcal:')}">Ouvrir sur iPhone / Mac</a>
        <button class="secondary" data-on="click:renew">Nouveau lien</button></div>
      <ul class="muted">
        <li><strong>Google Agenda</strong> (sur ordinateur) : Autres agendas → + → À partir de l'URL → coller le lien.</li>
        <li><strong>iPhone</strong> : « Ouvrir sur iPhone », ou Réglages → Calendrier → Comptes → Ajouter un compte → Autre → Calendrier avec abonnement.</li>
        <li><strong>Outlook</strong> : Ajouter un calendrier → S'abonner à partir du web → coller le lien.</li>
        <li>« Nouveau lien » coupe l'ancien : à faire si le lien a été partagé par erreur.</li>
      </ul>`);
    bind(el.querySelector('#cal'), {
      async copy() { try { await navigator.clipboard.writeText(url); el.querySelector('#err').textContent = 'Lien copié ✓'; } catch { el.querySelector('#cal-url').select(); } },
      renew: () => { if (confirm('Créer un nouveau lien ? L\'ancien cessera de fonctionner.')) return showLink(true).catch((x) => showError(el, x.message)); },
    });
  };
  bind(el, {
    back: () => (app.state.poolId ? app.go('pool', { poolId: app.state.poolId }) : app.state.me?.account?.state === 'approved' ? app.go('pools') : app.boot()),
    font: (e, n) => { localStorage.setItem('pm.fontScale', n.dataset.s); applyFontScale(Number(n.dataset.s)); aboutView(el, app); },
    cal: () => showLink(false).catch((x) => showError(el, x.message)),
  });
}
