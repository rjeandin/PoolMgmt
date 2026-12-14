import { escapeHtml } from './escape.js';

/** Gabarit HTML : chaque valeur insérée est échappée, sauf un autre gabarit ou raw(). */
export function html(strings, ...values) {
  let out = '';
  strings.forEach((s, i) => { out += s + (i < values.length ? part(values[i]) : ''); });
  return { __html: out };
}
function part(v) {
  if (v && typeof v === 'object' && '__html' in v) return v.__html;
  if (Array.isArray(v)) return v.map(part).join('');
  if (v === false || v === null || v === undefined) return '';
  return escapeHtml(v);
}
export const raw = (s) => ({ __html: s });

export function mount(el, tpl) { el.innerHTML = tpl.__html; return el; }

/** Relie les éléments [data-on="event:nom"] aux fonctions de `handlers`. */
export function bind(root, handlers) {
  root.querySelectorAll('[data-on]').forEach((node) => {
    const [event, name] = node.dataset.on.split(':');
    node.addEventListener(event, (e) => {
      if (event === 'submit') e.preventDefault();
      handlers[name]?.(e, node);
    });
  });
}

/** Lit les champs nommés d'un formulaire. */
export const formData = (form) => Object.fromEntries(new FormData(form).entries());
