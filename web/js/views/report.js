// Fiche de saison : bilan d'une année, à imprimer ou enregistrer en PDF (bouton Partager → Imprimer sur iPhone).
import { html, mount, bind } from '../dom.js';
import { badge } from '../icons.js';
import { REASONS, MAINTENANCE, SEASON_STATES } from '../labels.js';
import { SOURCES } from '../params.js';

const fr = (x, d = 2) => (x === null || x === undefined ? '–' : String(Math.round(x * 10 ** d) / 10 ** d).replace('.', ','));
const eur = (x) => `${fr(x)} €`;

export async function reportView(el, app, { poolId, year }) {
  const years = await app.api.call('poolYears', { poolId }).catch(() => []);
  const y = Number(year) || years[years.length - 1] || new Date().getFullYear();
  mount(el, html`<p class="skeleton">Préparation de la fiche de saison…</p>`);
  const r = await app.api.call('seasonReport', { poolId, year: y });
  const c = r.consumption || {};
  const total = r.days.green + r.days.orange + r.days.red;
  const pct = (n) => (total ? Math.round((100 * n) / total) : 0);
  mount(el, html`<div class="no-print"><button class="back" data-on="click:back">‹ Historique</button></div>
    <h1>Fiche de saison ${r.year}</h1>
    <div class="row no-print">
      <select aria-label="Année" data-on="change:year">${(years.length ? years : [y]).map((x) => html`<option value="${x}" ${x === r.year ? 'selected' : ''}>${x}</option>`)}</select>
      <button type="button" data-on="click:print">Imprimer ou enregistrer en PDF</button>
    </div>
    <p class="muted small no-print">Sur iPhone : le bouton ouvre l'impression ; choisissez « Enregistrer dans Fichiers » ou partagez le PDF.</p>
    <section class="card report">
      <h2>${r.pool.name}</h2>
      <p>${r.pool.volume_m3 ? `${fr(r.pool.volume_m3, 1)} m³ · ` : ''}état actuel : ${SEASON_STATES[r.pool.season_state] || r.pool.season_state} · fiche établie le ${new Date(r.generated_at).toLocaleDateString('fr-FR')}</p>
      <p><strong>${r.measurements}</strong> mesure(s)${Object.keys(r.sources).length ? ` (${Object.entries(r.sources).map(([k, n]) => `${SOURCES[k] || k} : ${n}`).join(', ')})` : ''},
        <strong>${r.treatments.count}</strong> traitement(s), <strong>${r.maintenance.count}</strong> entretien(s).</p>
    </section>
    <section class="card report"><h2>${badge('calendar')} État de l'eau, jour par jour</h2>
      ${total ? html`<p>${total} jour(s) mesuré(s) : <span class="pill ok">${r.days.green} vert(s) · ${pct(r.days.green)} %</span> <span class="pill warn">${r.days.orange} orange · ${pct(r.days.orange)} %</span> <span class="pill bad">${r.days.red} rouge(s) · ${pct(r.days.red)} %</span></p>
        <p class="muted small">Un jour prend la couleur de la pire valeur mesurée ce jour-là, d'après les plages actuelles de la piscine.</p>` : html`<p class="muted">Aucune mesure cette année.</p>`}
    </section>
    ${r.params.length ? html`<section class="card report"><h2>${badge('drop')} Valeurs</h2>
      <table class="report-table"><thead><tr><th>Mesure</th><th>Relevés</th><th>Min.</th><th>Moy.</th><th>Max.</th><th>Dans le vert</th></tr></thead>
      <tbody>${r.params.map((p) => html`<tr><td>${p.label}${p.unit ? ` (${p.unit})` : ''}</td><td>${p.n}</td><td>${fr(p.min)}</td><td>${fr(p.avg)}</td><td>${fr(p.max)}</td><td>${p.green_pct === null ? '–' : `${p.green_pct} %`}</td></tr>`)}</tbody></table></section>` : ''}
    <section class="card report"><h2>${badge('flask')} Traitements</h2>
      ${r.treatments.count ? html`<p>${Object.entries(r.treatments.by_reason).map(([k, n], i) => html`${i ? ' · ' : ''}${REASONS[k] || k} : ${n}`)}</p>` : html`<p class="muted">Aucun traitement noté.</p>`}
      ${(c.totals || []).length ? html`<table class="report-table"><thead><tr><th>Produit</th><th>Quantité</th><th>Coût</th></tr></thead>
        <tbody>${c.totals.map((t) => html`<tr><td>${t.name}</td><td>${fr(t.qty)} ${t.unit}</td><td>${t.cost === null || t.cost === undefined ? '–' : eur(t.cost)}</td></tr>`)}</tbody></table>
        <p><strong>Produits : ${eur(c.total_cost || 0)}</strong>${c.unpriced ? html` <span class="muted">(${c.unpriced} produit(s) sans prix)</span>` : ''}${c.electricity ? html` · électricité de la filtration estimée à ${eur(c.electricity.cost_per_month)} par mois` : ''}</p>` : ''}
    </section>
    <section class="card report"><h2>${badge('wrench')} Entretien</h2>
      ${r.maintenance.count ? html`<ul>${Object.entries(r.maintenance.by_type).map(([k, n]) => html`<li>${MAINTENANCE[k] || k} : ${n}</li>`)}</ul>` : html`<p class="muted">Aucun entretien noté.</p>`}
    </section>
    <p class="muted small">PoolMgmt — doses et plages indicatives ; la notice des produits fait foi.</p>`);
  bind(el, {
    back: () => app.go('history', { poolId }),
    year: (e, n) => reportView(el, app, { poolId, year: Number(n.value) }),
    print: () => window.print(),
  });
}
