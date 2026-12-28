import { html, mount, bind, showError } from '../dom.js';
import { emptyState } from '../icons.js';
import { parseNum } from '../volume.js';
import { PARAM, SOURCES, fmt } from '../params.js';
import { UNITS, REASONS, MAINTENANCE, frDateTime } from '../labels.js';
import { CATEGORY_LABELS } from './settings.js';
import { dateField, bindDateFields, readDate } from '../datefield.js';
import { photoPicker, bindPhotoPickers } from './photo.js';

/** Photo facultative jointe à une saisie : renvoie une fonction qui donne l'id (ou ''). */
function bindAttachment(el, app, poolId, kind) {
  let id = '';
  bindPhotoPickers(el, async (name, img) => {
    el.querySelector('#att').textContent = 'Envoi de la photo…';
    id = (await app.api.call('uploadAttachment', { poolId, mime: img.mime, base64: img.base64, kind })).id;
    el.querySelector('#att').textContent = 'Photo jointe ✓';
  }, (e) => showError(el, e.message));
  return () => id;
}

export async function treatmentView(el, app, { poolId, prefill = null }) {
  const d = await app.api.call('getPoolDetails', { poolId });
  const byCat = {};
  d.products.forEach((p) => (byCat[p.category] ||= []).push(p));
  mount(el, html`<h1>Nouveau traitement – ${d.pool.name}</h1>
    <form class="card" data-on="submit:save">
      ${dateField('t-at')}
      <label for="t-product">Produit</label>
      <select id="t-product" required><option value="">— choisir —</option>
        ${Object.entries(byCat).map(([c, list]) => html`<optgroup label="${CATEGORY_LABELS[c] || c}">${list.map((p) => html`<option value="${p.id}">${p.name}${p.brand ? ' – ' + p.brand : ''}</option>`)}</optgroup>`)}
      </select>
      <div class="row"><div class="grow"><label for="t-qty">Quantité</label><input id="t-qty" inputmode="decimal" required></div>
        <div><label for="t-unit">Unité</label><select id="t-unit">${UNITS.map((u) => html`<option value="${u}">${u}</option>`)}</select></div></div>
      <label for="t-reason">Motif</label><select id="t-reason">${Object.entries(REASONS).map(([k, l]) => html`<option value="${k}">${l}</option>`)}</select>
      <label for="t-note">Remarque</label><textarea id="t-note" rows="2" maxlength="500"></textarea>
      ${photoPicker('treatment')}<p id="att" class="muted"></p>
      <div id="warn"></div>
      <p class="error" id="err"></p>
      <div class="row"><button type="submit">Enregistrer le traitement</button><button type="button" class="secondary" data-on="click:cancel">Annuler</button></div>
    </form>`);
  bindDateFields(el);
  if (prefill) {
    // Pré-rempli depuis un conseil : produit, quantité, unité, motif (modifiables).
    const pick = prefill.product_id || d.products.find((p) => !p.deleted && p.category === prefill.category)?.id || '';
    el.querySelector('#t-product').value = pick;
    if (prefill.quantity) el.querySelector('#t-qty').value = String(prefill.quantity).replace('.', ',');
    if (UNITS.includes(prefill.unit)) el.querySelector('#t-unit').value = prefill.unit;
    if (REASONS[prefill.reason]) el.querySelector('#t-reason').value = prefill.reason;
  }
  const attachment = bindAttachment(el, app, poolId, 'other');
  const send = async (confirm) => {
    const qty = parseNum(el.querySelector('#t-qty').value);
    if (!el.querySelector('#t-product').value) return showError(el, 'Choisissez un produit');
    if (!Number.isFinite(qty) || qty <= 0) return showError(el, 'Quantité invalide');
    const treatment = { product_id: el.querySelector('#t-product').value, quantity: qty, unit: el.querySelector('#t-unit').value,
      reason: el.querySelector('#t-reason').value, note: el.querySelector('#t-note').value.trim() };
    const at = readDate(el, 't-at');
    if (at) treatment.taken_at = at;
    if (attachment()) treatment.attachment_id = attachment();
    if (confirm) treatment.confirm = true;
    try {
      const r = await app.api.call('addTreatment', { poolId, treatment });
      if (r.saved) return app.go('pool', { poolId });
      mount(el.querySelector('#warn'), html`<div class="warnbox" role="alert"><strong>Attention</strong>
        ${r.warnings.map((w) => html`<p>${w}</p>`)}
        <button type="button" class="danger" data-on="click:force">Enregistrer quand même</button></div>`);
      bind(el.querySelector('#warn'), { force: () => send(true) });
    } catch (x) { showError(el, x.message); }
  };
  bind(el, { save: () => send(false), cancel: () => app.go('pool', { poolId }) });
}

export async function maintenanceView(el, app, { poolId, type = '' }) {
  const d = await app.api.call('getPoolDetails', { poolId });
  mount(el, html`<h1>Nouvel entretien – ${d.pool.name}</h1>
    <form class="card" data-on="submit:save">
      ${dateField('e-at')}
      <label for="e-type">Opération</label>
      <select id="e-type">${Object.entries(MAINTENANCE).map(([k, l]) => html`<option value="${k}" ${k === type ? 'selected' : ''}>${l}</option>`)}</select>
      <label for="e-note">Remarque</label><textarea id="e-note" rows="2" maxlength="500"></textarea>
      ${photoPicker('maintenance')}<p id="att" class="muted"></p>
      <p class="error" id="err"></p>
      <div class="row"><button type="submit">Enregistrer l'entretien</button><button type="button" class="secondary" data-on="click:cancel">Annuler</button></div>
    </form>`);
  bindDateFields(el);
  const attachment = bindAttachment(el, app, poolId, 'other');
  bind(el, {
    cancel: () => app.go('pool', { poolId }),
    async save() {
      const maintenance = { type: el.querySelector('#e-type').value, note: el.querySelector('#e-note').value.trim() };
      const at = readDate(el, 'e-at');
      if (at) maintenance.taken_at = at;
      if (attachment()) maintenance.attachment_id = attachment();
      try { await app.api.call('addMaintenance', { poolId, maintenance }); app.go('pool', { poolId }); } catch (x) { showError(el, x.message); }
    },
  });
}

const KINDS = { all: 'Tout', measurements: 'Mesures', treatments: 'Traitements', maintenance: 'Entretien' };

export async function journalView(el, app, { poolId, days = 30, kind = 'all' }) {
  const d = await app.api.call('getPoolDetails', { poolId });
  const from = new Date(Date.now() - days * 86400000).toISOString();
  const j = await app.api.call('listJournal', { poolId, from });
  const items = [
    ...j.measurements.map((x) => ({ k: 'measurements', at: x.taken_at, x })),
    ...j.treatments.map((x) => ({ k: 'treatments', at: x.done_at, x })),
    ...j.maintenance.map((x) => ({ k: 'maintenance', at: x.done_at, x })),
  ].filter((i) => kind === 'all' || i.k === kind).sort((a, b) => (a.at < b.at ? 1 : -1));
  const me = app.state.me;
  const canWrite = d.role !== 'reader';
  const canDelete = (x) => d.role === 'admin' || (d.role === 'user' && x.created_by === me.email && Date.now() - new Date(x.created_at).getTime() < 86400000);
  const body = (i) => {
    const x = i.x;
    if (i.k === 'measurements') {
      return html`<strong>🧪 Mesure</strong> <small class="muted">${SOURCES[x.source] || x.source}</small>
        <div>${Object.entries(x.values).filter(([k]) => PARAM[k]).map(([k, v]) => `${PARAM[k].label} ${fmt(v)}${PARAM[k].unit ? ' ' + PARAM[k].unit : ''}`).join(' · ')}</div>`;
    }
    if (i.k === 'treatments') {
      return html`<strong>💧 ${x.product_name}</strong> : ${fmt(x.quantity)} ${x.unit} <small class="muted">${REASONS[x.reason] || x.reason}</small>
        ${x.obs_d1 || x.obs_d2 ? html`<div class="muted">Effet : ${x.obs_d1}${x.obs_d2 ? ' / ' + x.obs_d2 : ''}</div>` : ''}
        ${canWrite ? html`<details><summary>Noter l'effet (J+1, J+2)</summary>
          <form data-on="submit:obs" data-id="${x.id}" data-at="${x.done_at}">
            <label for="o1-${x.id}">Le lendemain</label><input id="o1-${x.id}" name="obs_d1" maxlength="300" value="${x.obs_d1}">
            <label for="o2-${x.id}">Le surlendemain</label><input id="o2-${x.id}" name="obs_d2" maxlength="300" value="${x.obs_d2}">
            <button type="submit" class="small">Enregistrer l'effet</button></form></details>` : ''}`;
    }
    return html`<strong>🧹 ${MAINTENANCE[x.type] || x.type}</strong>`;
  };
  mount(el, html`<h1>Journal – ${d.pool.name}</h1>
    ${canWrite ? html`<div class="row big-actions"><button data-on="click:go" data-view="measure">+ Mesure</button><button data-on="click:go" data-view="treatment">+ Traitement</button><button data-on="click:go" data-view="maintenance">+ Entretien</button></div>` : ''}
    <div class="row">
      <label for="j-days" class="inline">Période</label>
      <select id="j-days" data-on="change:days">${[7, 30, 90, 365].map((n) => html`<option value="${n}" ${n === days ? 'selected' : ''}>${n === 365 ? '1 an' : n + ' jours'}</option>`)}</select>
      <label for="j-kind" class="inline">Afficher</label>
      <select id="j-kind" data-on="change:kind">${Object.entries(KINDS).map(([k, l]) => html`<option value="${k}" ${k === kind ? 'selected' : ''}>${l}</option>`)}</select>
    </div>
    <p class="error" id="err"></p>
    <section class="card">${items.length ? html`<ul class="timeline">${items.map((i) => html`<li>
      <div class="when">${frDateTime(i.at)}</div>
      <div class="what">${body(i)}${i.x.note ? html`<div class="muted">${i.x.note}</div>` : ''}</div>
      ${canDelete(i.x) ? html`<button class="danger small" aria-label="Supprimer" data-on="click:del" data-k="${i.k}" data-id="${i.x.id}" data-at="${i.at}">✕</button>` : ''}
    </li>`)}</ul>` : emptyState('book', 'Rien de noté sur cette période. Les traitements et l\'entretien s\'ajoutent avec le bouton ＋.')}</section>
    <button class="secondary" data-on="click:back">Retour</button>`);
  const again = (o = {}) => journalView(el, app, { poolId, days, kind, ...o });
  bind(el, {
    go: (e, n) => app.go(n.dataset.view, { poolId }),
    days: (e) => again({ days: Number(e.target.value) }),
    kind: (e) => again({ kind: e.target.value }),
    back: () => app.go('pool', { poolId }),
    async del(e, n) {
      if (!confirm('Supprimer cette saisie ?')) return;
      try { await app.api.call('deleteEntry', { poolId, table: n.dataset.k, id: n.dataset.id, at: n.dataset.at }); await again(); } catch (x) { showError(el, x.message); }
    },
    async obs(e, n) {
      const f = new FormData(n);
      try { await app.api.call('setTreatmentObservation', { poolId, id: n.dataset.id, done_at: n.dataset.at, obs: { obs_d1: f.get('obs_d1'), obs_d2: f.get('obs_d2') } }); await again(); } catch (x) { showError(el, x.message); }
    },
  });
}
