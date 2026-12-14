import { html, mount, bind, showError } from '../dom.js';
import { parseNum } from '../volume.js';
import { PARAMS, PARAM, SOURCES, bandsFor, classify, deriveValues, fmt, COLOR_LABEL } from '../params.js';
import { photoPicker, bindPhotoPickers } from './photo.js';
import { resizeImage } from '../image.js';
import { dateField, bindDateFields, readDate } from '../datefield.js';


const field = (p) => html`<div class="mfield">
  <label for="m-${p.key}">${p.label}</label>
  <div class="minput"><input id="m-${p.key}" inputmode="decimal" autocomplete="off" data-param="${p.key}" data-on="input:value">
    <span class="unit">${p.unit}</span><span class="dot none" id="dot-${p.key}"></span></div>
</div>`;

export async function measureView(el, app, { poolId }) {
  const d = await app.api.call('getPoolDetails', { poolId });
  const state = { attachment: null };
  mount(el, html`<h1>Nouvelle mesure – ${d.pool.name}</h1>
    <form class="card" data-on="submit:save">
      ${dateField('m-at')}
      <label for="m-source">Source</label>
      <select id="m-source">${Object.entries(SOURCES).map(([k, l]) => html`<option value="${k}">${l}</option>`)}</select>
      ${PARAMS.filter((p) => p.group === 'main').map(field)}
      <details><summary>Plus de paramètres</summary>
        ${PARAMS.filter((p) => p.group === 'more').map(field)}
        <label for="m-aspect">Couleur et aspect de l'eau</label><input id="m-aspect" maxlength="200" placeholder="ex. légèrement verte, voile blanc">
      </details>
      <p id="derived" class="muted"></p>
      <label for="m-note">Remarque</label><textarea id="m-note" rows="2" maxlength="500"></textarea>
      <p>Photo de l'analyse (facultatif) : vous pouvez aussi coller une capture d'écran.</p>
      ${photoPicker('measure')}
      <p id="att" class="muted"></p>
      <div id="ai"></div>
      <p class="error" id="err"></p>
      <div class="row"><button type="submit">Enregistrer la mesure</button><button type="button" class="secondary" data-on="click:cancel">Annuler</button></div>
    </form>`);

  const read = () => {
    const v = {};
    el.querySelectorAll('[data-param]').forEach((n) => {
      const x = parseNum(n.value);
      if (n.value.trim() !== '' && Number.isFinite(x)) v[n.dataset.param] = x;
    });
    return v;
  };
  const paint = () => {
    const v = read();
    const bands = bandsFor(d.bands, d.overrides || [], v.cya ?? d.latest?.cya?.value);
    el.querySelectorAll('[data-param]').forEach((n) => {
      const k = n.dataset.param;
      const c = n.value.trim() === '' ? null : (Number.isFinite(parseNum(n.value)) ? classify(parseNum(n.value), bands[k]) : 'red');
      const dot = el.querySelector(`#dot-${k}`);
      dot.className = `dot ${c || 'none'}`;
      dot.title = COLOR_LABEL[c] || '';
    });
    const der = deriveValues(v);
    el.querySelector('#derived').textContent = Object.entries(der)
      .map(([k, x]) => `${PARAM[k].label} : ${fmt(x)} ${PARAM[k].unit} (${COLOR_LABEL[classify(x, bands[k])] || 'informatif'})`).join(' · ');
  };
  const attach = async (img) => {
    el.querySelector('#att').textContent = 'Envoi de la photo…';
    const { id } = await app.api.call('uploadAttachment', { poolId, mime: img.mime, base64: img.base64, kind: 'measurement_photo' });
    state.attachment = id;
    el.querySelector('#att').textContent = 'Photo jointe ✓';
    if (d.ai_enabled) {
      mount(el.querySelector('#ai'), html`<button type="button" class="secondary" data-on="click:aiRead">🤖 Lire les valeurs de la photo (IA)</button>`);
      bind(el.querySelector('#ai'), { aiRead });
    }
  };
  const aiRead = async () => {
    const box = el.querySelector('#ai');
    try {
      const r = await app.api.call('aiReadImage', { poolId, id: state.attachment });
      const keys = Object.keys(r.values);
      keys.forEach((k) => {
        const n = el.querySelector(`#m-${k}`);
        if (!n) return;
        n.value = String(r.values[k]).replace('.', ',');
        n.classList.add('ai-filled');
        if (n.closest('details')) n.closest('details').open = true;
      });
      if (SOURCES[r.source]) el.querySelector('#m-source').value = r.source;
      if (r.taken_at) el.querySelector('#m-at').value = r.taken_at;
      paint();
      mount(box, html`<p class="notice" role="status">${keys.length
        ? `${keys.length} valeur(s) lue(s) par l'IA, surlignées : vérifiez-les avant d'enregistrer.`
        : "L'IA n'a lu aucune valeur sur cette photo."}
        ${r.unreadable.length ? html`<br>Illisible : ${r.unreadable.join(', ')}.` : ''}${r.note ? html`<br>${r.note}` : ''}</p>`);
    } catch (x) { showError(el, x.message); }
  };
  const onError = (e) => { el.querySelector('#att').textContent = ''; showError(el, e.message); };
  bindPhotoPickers(el, (name, img) => attach(img), onError);
  bindDateFields(el);
  const onPaste = async (e) => {
    if (!el.isConnected) return document.removeEventListener('paste', onPaste);
    const file = [...(e.clipboardData?.files || [])].find((f) => f.type.startsWith('image/'));
    if (file) { e.preventDefault(); try { await attach(await resizeImage(file)); } catch (x) { onError(x); } }
  };
  document.addEventListener('paste', onPaste);

  bind(el, {
    value: paint,
    cancel: () => app.go('pool', { poolId }),
    async save() {
      const values = read();
      const bad = [...el.querySelectorAll('[data-param]')].find((n) => n.value.trim() !== '' && !Number.isFinite(parseNum(n.value)));
      if (bad) return showError(el, `${PARAM[bad.dataset.param].label} : nombre attendu`);
      const aspect = el.querySelector('#m-aspect').value.trim();
      if (aspect) values.aspect = aspect;
      if (!Object.keys(values).length) return showError(el, 'Saisissez au moins une valeur');
      const takenAt = readDate(el, 'm-at');
      const measurement = { source: el.querySelector('#m-source').value, values, note: el.querySelector('#m-note').value.trim() };
      if (takenAt) measurement.taken_at = takenAt;
      if (state.attachment) measurement.attachment_id = state.attachment;
      try {
        await app.api.call('addMeasurement', { poolId, measurement });
        document.removeEventListener('paste', onPaste);
        app.go('pool', { poolId });
      } catch (x) { showError(el, x.message); }
    },
  });
}
