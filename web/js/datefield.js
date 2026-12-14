import { html } from './dom.js';

const local = (d) => {
  const x = new Date(d);
  x.setMinutes(x.getMinutes() - x.getTimezoneOffset());
  return x.toISOString().slice(0, 16);
};

/** Champ date et heure (maintenant par défaut) avec raccourcis Hier / Avant-hier (même heure). */
export const dateField = (id, label = 'Date et heure') => html`<label for="${id}">${label}</label>
  <input id="${id}" type="datetime-local" value="${local(Date.now())}" required>
  <div class="row shortcuts">
    <button type="button" class="small secondary" data-date-for="${id}" data-days="0">Maintenant</button>
    <button type="button" class="small secondary" data-date-for="${id}" data-days="1">Hier</button>
    <button type="button" class="small secondary" data-date-for="${id}" data-days="2">Avant-hier</button>
  </div>`;

export function bindDateFields(root) {
  root.querySelectorAll('[data-date-for]').forEach((b) => b.addEventListener('click', () => {
    root.querySelector('#' + b.dataset.dateFor).value = local(Date.now() - Number(b.dataset.days) * 86400000);
  }));
}

/** Date ISO saisie, ou undefined si c'est « maintenant » (le serveur prend alors son heure). */
export function readDate(root, id) {
  const at = new Date(root.querySelector('#' + id).value);
  if (Number.isNaN(at.getTime()) || Math.abs(at - Date.now()) <= 120000) return undefined;
  return at.toISOString();
}
