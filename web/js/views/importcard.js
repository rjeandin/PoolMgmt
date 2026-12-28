// Carte « Importer des relevés » (Piscine → Données, admin) : fichier CSV ou tableau collé, aperçu, import par lots.
import { badge } from '../icons.js';
import { html, mount, bind, showError } from '../dom.js';
import { parseCsv, mapRows } from '../importcsv.js';
import { PARAM, SOURCES } from '../params.js';

const fr = (x) => String(x).replace('.', ',');
const CHUNK = 500;

export const importCard = () => html`<section class="card" id="import"><h2>${badge('upload')} Importer des relevés</h2>
  <p class="muted">Fichier CSV (export SpinTouch, iopool, tableur enregistré en CSV) ou tableau copié depuis Excel ou Google Sheets. Une colonne <strong>Date</strong> est nécessaire ; les colonnes pH, chlore, TAC, TH, stabilisant, phosphates, température… sont reconnues par leur titre. Un relevé déjà présent (même date, même source) n'est pas importé deux fois.</p>
  <label for="imp-file">Fichier</label><input type="file" id="imp-file" accept=".csv,.tsv,.txt,text/csv,text/plain" data-on="change:impfile">
  <label for="imp-text">ou collez le tableau</label><textarea id="imp-text" rows="4" data-on="input:imptext" placeholder="Date;pH;TAC&#10;31/08/2026;7,4;72"></textarea>
  <label for="imp-source">Source</label>
  <select id="imp-source">${Object.entries(SOURCES).filter(([k]) => k !== 'photo').map(([k, l]) => html`<option value="${k}" ${k === 'spintouch' ? 'selected' : ''}>${l}</option>`)}</select>
  <div id="imp-preview" aria-live="polite"></div>
</section>`;

export function bindImport(root, ctx) {
  let mapped = null;
  const box = () => root.querySelector('#imp-preview');
  const show = (text) => {
    mapped = null;
    if (!text.trim()) { mount(box(), html``); return; }
    try { mapped = mapRows(parseCsv(text)); } catch (e) { mount(box(), html`<p class="error">${e.message}</p>`); return; }
    const cols = mapped.columns.filter((c) => c.param && PARAM[c.param]);
    const ignored = mapped.columns.filter((c) => !c.param || (PARAM[c.param] && PARAM[c.param].group === 'calc'));
    mount(box(), html`<div class="import-preview">
      <p><strong>${mapped.rows.length}</strong> relevé(s) prêt(s) à importer${mapped.errors.length ? html`, <strong>${mapped.errors.length}</strong> ligne(s) écartée(s)` : ''}.</p>
      <p class="small">Colonnes reconnues : ${cols.map((c, i) => html`${i ? ', ' : ''}${c.header} → ${PARAM[c.param].label}`)}${ignored.length ? html`<br><span class="muted">Ignorées : ${ignored.map((c) => c.header).join(', ')}</span>` : ''}</p>
      ${mapped.errors.length ? html`<ul class="warn-list small">${mapped.errors.slice(0, 8).map((e) => html`<li>Ligne ${e.line} : ${e.message}</li>`)}${mapped.errors.length > 8 ? html`<li>…</li>` : ''}</ul>` : ''}
      ${mapped.rows.length ? html`<table class="history small"><thead><tr><th>Date</th>${cols.map((c) => html`<th>${PARAM[c.param].label}</th>`)}</tr></thead>
        <tbody>${mapped.rows.slice(0, 5).map((r) => html`<tr><td>${new Date(r.taken_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</td>${cols.map((c) => html`<td>${r.values[c.param] !== undefined ? fr(r.values[c.param]) : ''}</td>`)}</tr>`)}</tbody></table>
        <button type="button" data-on="click:impgo">Importer ${mapped.rows.length} relevé(s)</button>` : ''}
    </div>`);
    bind(box(), { impgo });
  };
  async function impgo() {
    if (!mapped?.rows.length) return;
    const source = root.querySelector('#imp-source').value;
    const total = { imported: 0, duplicates: 0, errors: [...mapped.errors] };
    try {
      for (let i = 0; i < mapped.rows.length; i += CHUNK) {
        mount(box(), html`<p>Import en cours… ${Math.min(i + CHUNK, mapped.rows.length)} / ${mapped.rows.length}</p>`);
        const r = await ctx.app.api.call('importMeasurements', { poolId: ctx.poolId, source, rows: mapped.rows.slice(i, i + CHUNK) });
        total.imported += r.imported; total.duplicates += r.duplicates; total.errors.push(...r.errors);
      }
    } catch (x) { showError(ctx.el, x.message); }
    mount(box(), html`<p class="notice" role="status"><strong>${total.imported}</strong> relevé(s) importé(s)${total.duplicates ? `, ${total.duplicates} déjà présent(s)` : ''}${total.errors.length ? `, ${total.errors.length} ligne(s) écartée(s)` : ''}. Ils apparaissent dans l'historique et les courbes.</p>`);
    mapped = null;
  }
  bind(root.querySelector('#import'), {
    impfile(e) {
      const f = e.target.files?.[0];
      if (!f) return;
      if (f.size > 5 * 1024 * 1024) return showError(ctx.el, 'Fichier trop gros (5 Mo au plus)');
      f.text().then((t) => { root.querySelector('#imp-text').value = ''; show(t); }, () => showError(ctx.el, 'Lecture du fichier impossible'));
    },
    imptext(e) { show(e.target.value); },
  });
}
