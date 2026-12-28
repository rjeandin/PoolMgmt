// Écran « Saisie rapide » : une phrase → mesure et traitements, vérifiés avant l'enregistrement.
import { html, mount, bind, showError } from '../dom.js';
import { parseQuick } from '../quick.js';
import { PARAM } from '../params.js';
import { REASONS } from '../labels.js';
import { dateField, bindDateFields, readDate } from '../datefield.js';

const fr = (x) => String(x).replace('.', ',');

export async function quickView(el, app, { poolId }) {
  const d = await app.api.call('getPoolDetails', { poolId });
  mount(el, html`<h1>Saisie rapide</h1>
    <form class="card" data-on="submit:save">
      <label for="q-text">Tapez ce que vous avez mesuré et versé</label>
      <textarea id="q-text" rows="3" maxlength="500" data-on="input:parse" placeholder="pH 7,3 chlore 1,2 eau 26° ajout 1 L oxygène actif"></textarea>
      <p class="muted small">Valeurs : pH, chlore (libre, total), eau ou 26°, TAC, TH, dureté calcique, stabilisant, phosphates, redox, sel… Produits : une quantité, son unité (mL, L, g, kg, galet) et le nom du produit.</p>
      <div id="q-preview" aria-live="polite"></div>
      ${dateField('q-at', 'Quand')}
      <label for="q-reason">Motif des traitements</label>
      <select id="q-reason">${Object.entries(REASONS).map(([k, l]) => html`<option value="${k}">${l}</option>`)}</select>
      <p class="error" id="err"></p>
      <div id="warn"></div>
      <button type="submit" class="block">Enregistrer</button>
      <button type="button" class="ghost block" data-on="click:cancel">Annuler</button>
    </form>`);
  bindDateFields(el);
  let parsed = { values: {}, treatments: [], unknown: [] };
  let measured = false, lastText = null, confirmIdx = -1;
  const done = new Set();
  const preview = () => {
    const txt = el.querySelector('#q-text').value;
    if (txt !== lastText) { lastText = txt; measured = false; done.clear(); confirmIdx = -1; mount(el.querySelector('#warn'), html``); }
    parsed = parseQuick(txt, d.products);
    const vals = Object.entries(parsed.values);
    mount(el.querySelector('#q-preview'), vals.length || parsed.treatments.length || parsed.unknown.length ? html`<div class="quick-preview">
      ${vals.length ? html`<p><strong>Mesure :</strong> ${vals.map(([k, v], i) => html`${i ? ' · ' : ''}${PARAM[k].label} ${parsed.qualifiers?.[k] || ''}${fr(v)}${PARAM[k].unit ? ' ' + PARAM[k].unit : ''}`)}</p>` : ''}
      ${parsed.treatments.length ? html`<p><strong>Traitement${parsed.treatments.length > 1 ? 's' : ''} :</strong> ${parsed.treatments.map((t, i) => html`${i ? ' · ' : ''}${fr(t.quantity)} ${t.unit} de ${t.product_name}`)}</p>` : ''}
      ${parsed.unknown.length ? html`<ul class="warn-list">${parsed.unknown.map((u) => html`<li>${u}</li>`)}</ul>` : ''}
    </div>` : html``);
  };
  const send = async () => {
    if (!Object.keys(parsed.values).length && !parsed.treatments.length) return showError(el, 'Rien de reconnu à enregistrer');
    const at = readDate(el, 'q-at');
    try {
      if (!measured && Object.keys(parsed.values).length) {
        const sent = Object.fromEntries(Object.entries(parsed.values).map(([k, v]) => [k, parsed.qualifiers?.[k] ? `${parsed.qualifiers[k]}${v}` : v]));
        const measurement = { source: 'manual', values: sent, note: el.querySelector('#q-text').value.trim().slice(0, 500) };
        if (at) measurement.taken_at = at;
        await app.api.call('addMeasurement', { poolId, measurement });
        measured = true;
      }
      for (const [i, t] of parsed.treatments.entries()) {
        if (done.has(i)) continue;
        const treatment = { product_id: t.product_id, quantity: t.quantity, unit: t.unit, reason: el.querySelector('#q-reason').value, note: '' };
        if (at) treatment.taken_at = at;
        if (i === confirmIdx) treatment.confirm = true;
        const r = await app.api.call('addTreatment', { poolId, treatment });
        if (!r.saved) {
          mount(el.querySelector('#warn'), html`<div class="warnbox" role="alert"><strong>Attention : ${t.product_name}</strong>
            ${r.warnings.map((w) => html`<p>${w}</p>`)}
            <button type="button" class="danger" data-on="click:force">Enregistrer quand même</button></div>`);
          bind(el.querySelector('#warn'), { force: () => { confirmIdx = i; send(); } });
          return;
        }
        done.add(i);
        confirmIdx = -1;
      }
      app.go('pool', { poolId });
    } catch (x) { showError(el, x.message); }
  };
  bind(el, { parse: preview, save: () => send(), cancel: () => app.go('pool', { poolId }) });
}
