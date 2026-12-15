// Onglet Stock : quantités de produits, alertes de stock bas, réapprovisionnement.
import { html, mount, bind, formData, showError } from '../dom.js';
import { icon } from '../icons.js';
import { CATEGORY_LABELS } from './settings.js';
import { parseNum } from '../volume.js';

const FAMILY = { g: 'mass', kg: 'mass', mL: 'volume', L: 'volume', galet: 'count', dose: 'dose' };
const UNITS_OF = (u) => Object.keys(FAMILY).filter((x) => FAMILY[x] === FAMILY[u]);
const f = (x) => String(Math.round(Number(x) * 100) / 100).replace('.', ',');
const has = (p) => p.stock_qty !== '' && p.stock_qty !== null && p.stock_qty !== undefined && p.stock_unit;
export const isLow = (p) => has(p) && p.stock_alert !== '' && p.stock_alert !== null && p.stock_alert !== undefined && Number(p.stock_qty) <= Number(p.stock_alert);

export async function stockView(el, app, { poolId }) {
  const d = await app.api.call('getPoolDetails', { poolId });
  const canWrite = d.role !== 'reader';
  const products = (d.products || []).filter((p) => !p.deleted);
  const tracked = products.filter(has).sort((a, b) => Number(isLow(b)) - Number(isLow(a)) || a.name.localeCompare(b.name));
  const others = products.filter((p) => !has(p));
  const low = tracked.filter(isLow);
  const item = (p) => html`<li class="card stock-item ${isLow(p) ? 'low' : ''}">
    <span><strong>${p.name}</strong><br><small class="muted">${CATEGORY_LABELS[p.category] || p.category}${p.stock_alert !== '' && p.stock_alert != null ? ` · alerte sous ${f(p.stock_alert)} ${p.stock_unit}` : ''}</small></span>
    <span class="qty">${f(p.stock_qty)} <small>${p.stock_unit}</small></span>
    ${isLow(p) ? html`<span class="pill bad-pill">Stock bas : à racheter</span>` : ''}
    ${canWrite ? html`<form data-on="submit:restock" data-id="${p.id}"><input name="quantity" inputmode="decimal" aria-label="Quantité ajoutée pour ${p.name}" placeholder="Quantité" required>
      <select name="unit" aria-label="Unité">${UNITS_OF(p.stock_unit).map((u) => html`<option ${u === p.stock_unit ? 'selected' : ''}>${u}</option>`)}</select>
      <button type="submit" class="small secondary">+ Réapprovisionner</button></form>` : ''}
  </li>`;
  mount(el, html`<h1>Stock de produits</h1><p class="error" id="err"></p>
    ${low.length ? html`<p class="verdict bad"><strong>${low.length} produit(s) à racheter</strong><br><small>${low.map((p) => p.name).join(', ')}</small></p>` : ''}
    ${tracked.length ? html`<ul class="stock">${tracked.map(item)}</ul>` : html`<p class="muted">Aucun stock renseigné pour l'instant.</p>`}
    ${others.length ? html`<details class="card"><summary>Produits sans stock suivi (${others.length})</summary>
      <ul>${others.map((p) => html`<li>${p.name} <small class="muted">· ${CATEGORY_LABELS[p.category] || p.category}</small>
        ${canWrite ? html`<form class="row" data-on="submit:restock" data-id="${p.id}"><input name="quantity" inputmode="decimal" aria-label="Quantité en stock pour ${p.name}" placeholder="Quantité" required style="width:6rem">
          <select name="unit" aria-label="Unité">${Object.keys(FAMILY).map((u) => html`<option>${u}</option>`)}</select><button type="submit" class="small secondary">Suivre le stock</button></form>` : ''}</li>`)}</ul></details>` : ''}
    <p class="muted small">Le stock baisse tout seul à chaque traitement noté (si l'unité est compatible). Seuils d'alerte et catalogue : Piscine → Produits.</p>
    ${d.role === 'admin' ? html`<button class="secondary" data-on="click:catalog">${icon('flask', 18)} Gérer le catalogue de produits</button>` : ''}`);
  bind(el, {
    async restock(e, n) {
      const v = formData(e.target);
      if (!(parseNum(v.quantity) > 0)) return showError(el, 'Quantité : nombre positif attendu');
      try { await app.api.call('restockProduct', { poolId, product: { id: n.dataset.id, quantity: parseNum(v.quantity), unit: v.unit } }); await stockView(el, app, { poolId }); } catch (x) { showError(el, x.message); }
    },
    catalog: () => app.go('settings', { poolId, tab: 'products' }),
  });
}
