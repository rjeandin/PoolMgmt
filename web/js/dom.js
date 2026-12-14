import { escapeHtml } from './escape.js';

/** HTML de confiance : seules html`` et raw() en créent (jamais une donnée reçue du serveur). */
class SafeHtml {
  #html;
  constructor(s) { this.#html = s; }
  toString() { return this.#html; }
}

/** Gabarit HTML : chaque valeur insérée est échappée, sauf un autre gabarit ou raw(). */
export function html(strings, ...values) {
  let out = '';
  strings.forEach((s, i) => { out += s + (i < values.length ? part(values[i]) : ''); });
  return new SafeHtml(out);
}
function part(v) {
  if (v instanceof SafeHtml) return v.toString();
  if (Array.isArray(v)) return v.map(part).join('');
  if (v === false || v === null || v === undefined) return '';
  return escapeHtml(v);
}
export const raw = (s) => new SafeHtml(String(s));

export function mount(el, tpl) {
  if (!(tpl instanceof SafeHtml)) throw new TypeError('mount attend un gabarit html``');
  el.innerHTML = tpl.toString();
  return el;
}

/** Relie les éléments [data-on="event:nom"] aux fonctions de `handlers`. */
export function bind(root, handlers) {
  root.querySelectorAll('[data-on]').forEach((node) => {
    const [event, name] = node.dataset.on.split(':');
    node.addEventListener(event, (e) => {
      if (event === 'submit') e.preventDefault();
      // Pendant une action en cours, le bouton est grisé : pas de double clic, retour visuel immédiat.
      const target = event === 'submit' ? node.querySelector('[type=submit]') : (event === 'click' ? node : null);
      if (target?.classList.contains('busy')) return;
      const r = handlers[name]?.(e, node);
      if (target && r && typeof r.then === 'function') {
        target.classList.add('busy');
        target.setAttribute('aria-busy', 'true');
        const done = () => { target.classList.remove('busy'); target.removeAttribute('aria-busy'); };
        r.then(done, done);
      }
    });
  });
}

/** Lit les champs nommés d'un formulaire. */
export const formData = (form) => Object.fromEntries(new FormData(form).entries());

/** Affiche un message dans #err de la vue, si elle est toujours affichée. */
export function showError(root, message) {
  const node = root.querySelector('#err');
  if (node) node.textContent = message;
}
