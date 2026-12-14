import { html, mount, bind, showError } from '../dom.js';
import { PARAMS, PARAM, SOURCES, classify, fmt } from '../params.js';
import { lineChart } from '../chart.js';

const PERIODS = { 7: '7 jours', 30: '30 jours', 90: '90 jours', 365: '1 an', 0: 'Tout' };

export async function historyView(el, app, { poolId, days = 30, param = '' }) {
  const d = await app.api.call('getPoolDetails', { poolId });
  const to = new Date();
  const from = days ? new Date(to.getTime() - days * 86400000) : new Date('2000-01-01T00:00:00Z');
  // Fin de période laissée au serveur (son horloge) : une mesure tout juste ajoutée apparaît toujours.
  const rows = await app.api.call('listMeasurements', { poolId, from: from.toISOString() });
  const present = PARAMS.filter((p) => rows.some((r) => typeof r.values[p.key] === 'number'));
  const series = (k) => rows.filter((r) => typeof r.values[k] === 'number').map((r) => ({ t: new Date(r.taken_at), v: r.values[k] }));
  const charts = param ? [param] : ['ph', d.regime === 'active_oxygen_liquid' ? 'ao' : 'fc'];
  const me = app.state.me;
  const canDelete = (r) => d.role === 'admin' || (d.role === 'user' && r.created_by === me.email && Date.now() - new Date(r.created_at).getTime() < 86400000);
  const when = (iso) => new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });

  mount(el, html`<h1>Historique – ${d.pool.name}</h1>
    <div class="row">
      <label for="h-days" class="inline">Période</label>
      <select id="h-days" data-on="change:period">${Object.entries(PERIODS).map(([k, l]) => html`<option value="${k}" ${Number(k) === days ? 'selected' : ''}>${l}</option>`)}</select>
      <label for="h-param" class="inline">Courbe</label>
      <select id="h-param" data-on="change:param"><option value="">pH et chlore</option>
        ${present.map((p) => html`<option value="${p.key}" ${p.key === param ? 'selected' : ''}>${p.label}</option>`)}</select>
    </div>
    <p class="error" id="err"></p>
    ${charts.map((k) => html`<section class="card"><h2>${PARAM[k].label}${PARAM[k].unit ? ` (${PARAM[k].unit})` : ''}</h2>${lineChart(series(k), d.bands[k], { label: PARAM[k].label })}</section>`)}
    <section class="card">
      <div class="row"><h2 class="grow">${rows.length} mesure(s)</h2><button class="secondary" data-on="click:csv" ${rows.length ? '' : 'disabled'}>Exporter (CSV)</button></div>
      <div class="scroll"><table class="history">
        <thead><tr><th>Date</th>${present.map((p) => html`<th>${p.label}</th>`)}<th>Source</th><th></th></tr></thead>
        <tbody>${rows.map((r) => html`<tr>
          <td>${when(r.taken_at)}${r.note ? html`<br><small class="muted">${r.note}</small>` : ''}</td>
          ${present.map((p) => {
            const v = r.values[p.key];
            return html`<td class="${typeof v === 'number' ? classify(v, d.bands[p.key]) || '' : ''}">${typeof v === 'number' ? fmt(v) : ''}</td>`;
          })}
          <td>${SOURCES[r.source] || r.source}</td>
          <td>${canDelete(r) ? html`<button class="danger small" aria-label="Supprimer la mesure du ${when(r.taken_at)}" data-on="click:del" data-id="${r.id}" data-at="${r.taken_at}">✕</button>` : ''}</td>
        </tr>`)}</tbody>
      </table></div>
    </section>
    <button class="secondary" data-on="click:back">Retour</button>`);

  bind(el, {
    period: (e) => historyView(el, app, { poolId, days: Number(e.target.value), param }),
    param: (e) => historyView(el, app, { poolId, days, param: e.target.value }),
    back: () => app.go('pool', { poolId }),
    async del(e, n) {
      if (!confirm('Supprimer cette mesure ?')) return;
      try { await app.api.call('deleteMeasurement', { poolId, id: n.dataset.id, taken_at: n.dataset.at }); await historyView(el, app, { poolId, days, param }); } catch (x) { showError(el, x.message); }
    },
    csv() {
      const cols = PARAMS.filter((p) => rows.some((r) => r.values[p.key] !== undefined));
      // Texte libre : neutralise les formules à l'ouverture dans Excel (=, +, -, @…), puis met entre guillemets si besoin.
      const q = (raw) => {
        const s = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
        return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const lines = [['date', 'source', ...cols.map((p) => p.key), 'aspect', 'remarque'].join(';')];
      rows.slice().reverse().forEach((r) => lines.push([r.taken_at, r.source, ...cols.map((p) => fmt(r.values[p.key] ?? '')), q(String(r.values.aspect || '')), q(r.note || '')].join(';')));
      const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `mesures-${d.pool.name.replace(/[^\w-]+/g, '_')}-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
  });
}
