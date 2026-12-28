// Onglet Stock : quantités de produits, alertes de stock bas, réapprovisionnement.
import { html, mount, bind, formData, showError } from '../dom.js';
import { icon, badge } from '../icons.js';
import { CATEGORY_LABELS } from './settings.js';
import { parseNum } from '../volume.js';

const FAMILY = { g: 'mass', kg: 'mass', mL: 'volume', L: 'volume', galet: 'count', dose: 'dose' };
const UNITS_OF = (u) => Object.keys(FAMILY).filter((x) => FAMILY[x] === FAMILY[u]);
const f = (x) => String(Math.round(Number(x) * 100) / 100).replace('.', ',');
const has = (p) => p.stock_qty !== '' && p.stock_qty !== null && p.stock_qty !== undefined && p.stock_unit;
export const isLow = (p) => has(p) && p.stock_alert !== '' && p.stock_alert !== null && p.stock_alert !== undefined && Number(p.stock_qty) <= Number(p.stock_alert);

const SEGS = { stock: 'Stock', conso: 'Consommation et coûts' };
const eur = (x) => `${(Math.round(Number(x) * 100) / 100).toFixed(2).replace('.', ',')} €`;
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

export async function stockView(el, app, { poolId, tab = 'stock' }) {
  mount(el, html`<h1>Stock de produits</h1>
    <div class="seg" role="tablist">${Object.entries(SEGS).map(([k, l]) => html`<button role="tab" class="${k === tab ? 'active' : ''}" aria-selected="${k === tab}" data-on="click:seg" data-t="${k}">${l}</button>`)}</div>
    <p class="error" id="err"></p><div id="panel"></div>`);
  bind(el, { seg: (e, n) => stockView(el, app, { poolId, tab: n.dataset.t }) });
  const panel = el.querySelector('#panel');
  return tab === 'conso' ? consoPanel(panel, app, poolId, el) : stockPanel(panel, app, poolId, el);
}

async function stockPanel(el, app, poolId, page) {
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
      <input name="price" inputmode="decimal" aria-label="Prix payé pour ${p.name} (€, facultatif)" placeholder="Prix € (facult.)" style="width:7rem">
      <button type="submit" class="small secondary">+ Réapprovisionner</button></form>` : ''}
  </li>`;
  if (!el.isConnected) return;
  mount(el, html`${low.length ? html`<p class="verdict bad"><strong>${low.length} produit(s) à racheter</strong><br><small>${low.map((p) => p.name).join(', ')}</small></p>` : ''}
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
      if (!(parseNum(v.quantity) > 0)) return showError(page, 'Quantité : nombre positif attendu');
      const product = { id: n.dataset.id, quantity: parseNum(v.quantity), unit: v.unit };
      if (v.price && String(v.price).trim()) {
        product.price = parseNum(v.price);
        if (!(product.price >= 0)) return showError(page, 'Prix : nombre attendu');
      }
      try { await app.api.call('restockProduct', { poolId, product }); await stockView(page, app, { poolId }); } catch (x) { showError(page, x.message); }
    },
    catalog: () => app.go('settings', { poolId, tab: 'products' }),
  });
}

/** Bilan de l'année : coût par mois, produits consommés, électricité estimée. */
async function consoPanel(el, app, poolId, page, year = new Date().getFullYear()) {
  const [c, years] = await Promise.all([app.api.call('consumption', { poolId, year }), app.api.call('poolYears', { poolId }).catch(() => [])]);
  if (!el.isConnected) return;
  const ys = [...new Set([...(years || []), year, new Date().getFullYear()])].sort((a, b) => b - a);
  const max = Math.max(0.01, ...c.months.map((m) => m.cost));
  mount(el, html`<div class="row"><label for="c-year">Année</label><select id="c-year" data-on="change:year">${ys.map((y) => html`<option value="${y}" ${y === c.year ? 'selected' : ''}>${y}</option>`)}</select></div>
    <section class="card"><h2>${badge('flask')} Produits ${c.year}</h2>
      ${c.totals.length ? html`<p class="big">${eur(c.total_cost)}${c.unpriced ? html` <small class="muted">+ ${c.unpriced} produit(s) sans prix</small>` : ''}</p>
        <table class="history"><thead><tr><th>Produit</th><th>Quantité</th><th>Coût</th></tr></thead>
        <tbody>${c.totals.map((t) => html`<tr><td>${t.name}</td><td>${f(t.qty)} ${t.unit}</td><td>${t.priced ? eur(t.cost) : html`<span class="muted">prix ?</span>`}</td></tr>`)}</tbody></table>
        ${c.unpriced ? html`<p class="muted small">Indiquez le prix payé en réapprovisionnant (onglet Stock) ou un prix par kg ou par litre dans Piscine → Produits.</p>` : ''}`
      : html`<p class="muted">Aucun traitement noté en ${c.year}.</p>`}
    </section>
    ${c.months.length ? html`<section class="card"><h2>${badge('euro')} Par mois</h2>
      <ul class="bars-month">${c.months.map((m) => html`<li><span class="m">${MONTHS[Number(m.month.slice(5, 7)) - 1]}</span>
        <span class="bar" aria-hidden="true"><i style="width:${Math.round((m.cost / max) * 100)}%"></i></span>
        <span class="v">${m.cost ? eur(m.cost) : '–'}</span>
        <small class="muted">${m.items.map((i) => `${i.name} ${f(i.qty)} ${i.unit}`).join(' · ')}</small></li>`)}</ul></section>` : ''}
    <section class="card"><h2>${badge('bolt')} Électricité de la filtration</h2>
      ${c.electricity ? html`<p>Environ <strong>${c.electricity.kwh_per_month} kWh par mois</strong>${c.electricity.cost_per_month !== null ? html`, soit <strong>${eur(c.electricity.cost_per_month)}</strong>` : ''} à ${f(c.electricity.hours_per_day)} h par jour.</p>
        <p class="muted small">Estimation à partir de la puissance de la pompe et de la durée minimale de filtration (Piscine → Bassin). En heures creuses, le coût réel est plus bas.</p>`
      : html`<p class="muted">Renseignez la puissance de la pompe et le prix du kWh dans Piscine → Bassin → Filtration pour l'estimer.</p>`}
    </section>`);
  bind(el, { year: (e) => consoPanel(el, app, poolId, page, Number(e.target.value)).catch((x) => showError(page, x.message)) });
}
