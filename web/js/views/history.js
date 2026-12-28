import { measurementsCsv, downloadCsv, safeName } from '../csv.js';
import { badge } from '../icons.js';
import { html, mount, bind, showError } from '../dom.js';
import { PARAMS, PARAM, SOURCES, classify, fmt, qualifiedValue, fmtQ } from '../params.js';
import { lineChart } from '../chart.js';
import { loadImages } from './photo.js';
import { journalView } from './journal.js';
import { worstColor } from '../health.js';

const SEGS = { measures: 'Mesures', journal: 'Traitements et entretien', calendar: 'Calendrier' };

/** Onglet Historique : mesures, journal (traitements et entretien), calendrier de santé. */
export async function historyView(el, app, { poolId, tab = 'measures', ...rest }) {
  mount(el, html`<div class="row"><h1 class="grow">Historique</h1><button type="button" class="secondary small" data-on="click:report">Fiche de saison</button></div>
    <div class="seg" role="tablist">${Object.entries(SEGS).map(([k, l]) => html`<button role="tab" class="${k === tab ? 'active' : ''}" aria-selected="${k === tab}" data-on="click:seg" data-t="${k}">${l}</button>`)}</div>
    <div id="panel"></div>`);
  bind(el, { seg: (e, n) => historyView(el, app, { poolId, tab: n.dataset.t }), report: () => app.go('report', { poolId }) });
  const panel = el.querySelector('#panel');
  if (tab === 'journal') return journalView(panel, app, { poolId, ...rest });
  if (tab === 'calendar') return calendarPanel(panel, app, { poolId });
  return measuresPanel(panel, app, { poolId, ...rest });
}

/** Une case par jour, colorée selon la pire valeur mesurée ce jour-là. */
async function calendarPanel(el, app, { poolId, months = 4 }) {
  const d = await app.api.call('getPoolDetails', { poolId });
  const start = new Date(); start.setDate(1); start.setMonth(start.getMonth() - (months - 1)); start.setHours(0, 0, 0, 0);
  const rows = await app.api.call('listMeasurements', { poolId, from: start.toISOString() });
  const byDay = {};
  for (const r of rows) {
    const day = new Date(r.taken_at).toLocaleDateString('sv-SE');
    for (const [k, v] of Object.entries(r.values || {})) {
      const c = typeof v === 'number' ? classify(qualifiedValue(v, r.qualifiers?.[k]), d.bands[k]) : null;
      if (c) (byDay[day] ||= []).push(c);
    }
  }
  const LBL = { green: 'eau correcte', orange: 'à surveiller', red: 'à corriger' };
  const month = (y, m) => {
    const first = new Date(y, m, 1), n = new Date(y, m + 1, 0).getDate();
    const lead = (first.getDay() + 6) % 7;
    const cells = [];
    for (let i = 0; i < lead; i++) cells.push(html`<span class="empty"></span>`);
    for (let dd = 1; dd <= n; dd++) {
      const key = new Date(y, m, dd).toLocaleDateString('sv-SE');
      const c = worstColor(byDay[key] || []);
      cells.push(html`<span class="${c || ''}" title="${key}${c ? ' : ' + LBL[c] : ''}">${dd}</span>`);
    }
    return html`<p class="cal-month">${first.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</p>
      <div class="cal" role="img" aria-label="${first.toLocaleDateString('fr-FR', { month: 'long' })} : ${Object.keys(byDay).filter((k) => k.startsWith(key0(y, m))).length} jour(s) mesuré(s)">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((w) => html`<span class="empty"><b>${w}</b></span>`)}${cells}</div>`;
  };
  const key0 = (y, m) => `${y}-${String(m + 1).padStart(2, '0')}`;
  const list = [];
  for (let i = months - 1; i >= 0; i--) { const t = new Date(); t.setDate(1); t.setMonth(t.getMonth() - i); list.push([t.getFullYear(), t.getMonth()]); }
  const counts = { green: 0, orange: 0, red: 0 };
  Object.values(byDay).forEach((cs) => { counts[worstColor(cs)]++; });
  mount(el, html`<section class="card"><h2>${badge('calendar')} Santé de l'eau, jour par jour</h2>
    <p class="legend-t"><span><i style="background:var(--ok)"></i>Correcte (${counts.green} j)</span><span><i style="background:var(--warn)"></i>À surveiller (${counts.orange} j)</span><span><i style="background:var(--bad)"></i>À corriger (${counts.red} j)</span><span><i style="background:var(--line)"></i>Pas de mesure</span></p>
    ${list.reverse().map(([y, m]) => month(y, m))}
    <p class="muted small">Chaque case prend la couleur de la valeur la moins bonne mesurée ce jour-là.</p></section>`);
}

const PERIODS = { 7: '7 jours', 30: '30 jours', 90: '90 jours', 365: '1 an', 0: 'Tout' };

async function measuresPanel(el, app, { poolId, days = 30, param = '' }) {
  const d = await app.api.call('getPoolDetails', { poolId });
  const to = new Date();
  const from = days ? new Date(to.getTime() - days * 86400000) : new Date('2000-01-01T00:00:00Z');
  // Fin de période laissée au serveur (son horloge) : une mesure tout juste ajoutée apparaît toujours.
  const rows = await app.api.call('listMeasurements', { poolId, from: from.toISOString() });
  const present = PARAMS.filter((p) => rows.some((r) => typeof r.values[p.key] === 'number'));
  const series = (k) => rows.filter((r) => typeof r.values[k] === 'number' && !r.qualifiers?.[k]).map((r) => ({ t: new Date(r.taken_at), v: r.values[k] }));
  const charts = param ? [param] : ['ph', d.regime === 'active_oxygen_liquid' ? 'ao' : 'fc'];
  const me = app.state.me;
  const canDelete = (r) => d.role === 'admin' || (d.role === 'user' && r.created_by === me.email && Date.now() - new Date(r.created_at).getTime() < 86400000);
  const when = (iso) => new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });

  mount(el, html`<div class="row">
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
          <td>${when(r.taken_at)}${r.note ? html`<br><small class="muted">${r.note}</small>` : ''}
            ${r.attachment_id ? html`<br><button class="secondary small" data-on="click:photo" data-att="${r.attachment_id}" aria-expanded="false">📷 Photo</button><div class="photo-slot"></div>` : ''}</td>
          ${present.map((p) => {
            const v = r.values[p.key];
            const q = r.qualifiers?.[p.key] || '';
            return html`<td class="${typeof v === 'number' ? classify(qualifiedValue(v, q), d.bands[p.key]) || '' : ''}">${typeof v === 'number' ? fmtQ(v, q) : ''}</td>`;
          })}
          <td>${SOURCES[r.source] || r.source}</td>
          <td>${canDelete(r) ? html`<button class="danger small" aria-label="Supprimer la mesure du ${when(r.taken_at)}" data-on="click:del" data-id="${r.id}" data-at="${r.taken_at}">✕</button>` : ''}</td>
        </tr>`)}</tbody>
      </table></div>
    </section>`);

  bind(el, {
    period: (e) => measuresPanel(el, app, { poolId, days: Number(e.target.value), param }),
    param: (e) => measuresPanel(el, app, { poolId, days, param: e.target.value }),
    async del(e, n) {
      if (!confirm('Supprimer cette mesure ?')) return;
      try { await app.api.call('deleteMeasurement', { poolId, id: n.dataset.id, taken_at: n.dataset.at }); await measuresPanel(el, app, { poolId, days, param }); } catch (x) { showError(el, x.message); }
    },
    async photo(e, n) {
      const slot = n.nextElementSibling;
      if (slot.firstChild) { mount(slot, html``); n.setAttribute('aria-expanded', 'false'); return; }
      mount(slot, html`<img class="photo history-photo" alt="Photo de la mesure" data-attachment="${n.dataset.att}">`);
      n.setAttribute('aria-expanded', 'true');
      await loadImages(slot, app, poolId);
    },
    csv() {
      downloadCsv(`mesures-${safeName(d.pool.name)}-${new Date().toISOString().slice(0, 10)}.csv`, measurementsCsv(rows.slice().reverse()));
    },
  });
}
