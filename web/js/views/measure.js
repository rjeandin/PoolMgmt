import { html, mount, bind, showError } from '../dom.js';
import { parseNum } from '../volume.js';
import { PARAMS, PARAM, SOURCES, bandsFor, classify, deriveValues, fmt, COLOR_LABEL } from '../params.js';
import { photoPicker, bindPhotoPickers } from './photo.js';
import { dateField, bindDateFields, readDate } from '../datefield.js';
import { icon } from '../icons.js';
import { waterStatus } from '../status.js';
import { computeAdvice } from '../advice.js';


const field = (p) => html`<div class="mfield">
  <label for="m-${p.key}">${p.label}</label>
  <div class="minput"><input id="m-${p.key}" inputmode="decimal" autocomplete="off" data-param="${p.key}" data-on="input:value">
    <span class="unit">${p.unit}</span><span class="dot none" id="dot-${p.key}"></span></div>
</div>`;

export async function measureView(el, app, { poolId }) {
  const d = await app.api.call('getPoolDetails', { poolId });
  const state = { attachment: null };
  mount(el, html`<h1>Nouvelle mesure</h1>
    <form data-on="submit:save">
      <section class="card photo-block"><h2>${icon('camera', 20)} Photo de l'analyse <small class="muted">(facultatif)</small></h2>
        <p class="muted small">Photo du SpinTouch ou de la bandelette, image, ou capture d'écran copiée.${d.ai_enabled ? " L'IA peut ensuite lire les valeurs." : ''}</p>
        ${photoPicker('measure')}
        <div id="preview"></div>
        <p id="att" class="muted"></p>
        <div id="ai"></div>
      </section>
      <section class="card main-params"><h2>${icon('drop', 20)} Valeurs</h2>
        ${PARAMS.filter((p) => p.group === 'main').map(field)}
        <details><summary>Plus de paramètres</summary>
          ${PARAMS.filter((p) => p.group === 'more').map(field)}
          <label for="m-aspect">Couleur et aspect de l'eau</label><input id="m-aspect" maxlength="200" placeholder="ex. légèrement verte, voile blanc">
        </details>
        <p id="derived" class="muted"></p>
      </section>
      <section class="card"><h2>${icon('clipboard', 20)} Quand et comment</h2>
        ${dateField('m-at')}
        <label for="m-source">Source</label>
        <select id="m-source">${Object.entries(SOURCES).map(([k, l]) => html`<option value="${k}">${l}</option>`)}</select>
        <label for="m-note">Remarque</label><textarea id="m-note" rows="2" maxlength="500"></textarea>
      </section>
      <p class="error" id="err"></p>
      <div class="sticky-save"><button type="submit" class="accent">Enregistrer la mesure</button></div>
      <div class="row" style="justify-content:center;margin-top:.6rem"><button type="button" class="ghost" data-on="click:cancel">Annuler</button></div>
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
    mount(el.querySelector('#preview'), html`<img class="photo" alt="Photo jointe" src="data:${img.mime};base64,${img.base64}">`);
    const { id } = await app.api.call('uploadAttachment', { poolId, mime: img.mime, base64: img.base64, kind: 'measurement_photo' });
    state.attachment = id;
    el.querySelector('#att').textContent = 'Photo jointe ✓';
    if (d.ai_enabled) {
      mount(el.querySelector('#ai'), html`<button type="button" class="accent block" data-on="click:aiRead">${icon('sparkle', 20)} Lire les valeurs de la photo (IA)</button>`);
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

  bind(el, {
    value: paint,
    cancel: () => app.go('pool', { poolId }),
    async save() {
      const values = read();
      const bad = [...el.querySelectorAll('[data-param]')].find((n) => n.value.trim() !== '' && !Number.isFinite(parseNum(n.value)));
      if (bad) return showError(el, `${PARAM[bad.dataset.param].label} : nombre attendu`);
      const aspect = el.querySelector('#m-aspect').value.trim();
      if (aspect) values.aspect = aspect;
      if (!Object.keys(values).length && !state.attachment) return showError(el, 'Saisissez au moins une valeur ou joignez une photo');
      const takenAt = readDate(el, 'm-at');
      const measurement = { source: el.querySelector('#m-source').value, values, note: el.querySelector('#m-note').value.trim() };
      if (takenAt) measurement.taken_at = takenAt;
      if (state.attachment) measurement.attachment_id = state.attachment;
      try {
        await app.api.call('addMeasurement', { poolId, measurement });
        resultView(el, app, d, values, poolId);
      } catch (x) { showError(el, x.message); }
    },
  });
}

/** Après l'enregistrement : couleurs, conseils recalculés, et le traitement à noter. */
function resultView(el, app, d, values, poolId) {
  const at = new Date().toISOString();
  const bands = bandsFor(d.bands, d.overrides || [], values.cya ?? d.latest?.cya?.value);
  const all = { ...values, ...deriveValues(values) };
  const latest = { ...(d.latest || {}) };
  for (const [k, v] of Object.entries(all)) {
    if (typeof v === 'number') latest[k] = { value: v, color: classify(v, bands[k]), taken_at: at, source: 'manual' };
  }
  const fresh = Object.fromEntries(Object.entries(latest).filter(([k]) => typeof all[k] === 'number'));
  const st = waterStatus(fresh);
  const advice = computeAdvice({ latest, bands, regime: d.regime, volume: d.pool.volume_m3, products: d.products, days: null, season: d.pool.season_state });
  const dose = advice.find((a) => a.dose)?.dose || null;
  const shown = PARAMS.filter((p) => typeof all[p.key] === 'number');
  mount(el, html`<section class="hero ${Object.keys(fresh).length ? st.level : 'none'}">
      <div class="h-top"><span class="h-icon">${icon(st.level === 'ok' ? 'check' : 'drop', 26)}</span>
        <div><h1 class="h-pool">Mesure enregistrée</h1><div class="h-label">${Object.keys(fresh).length ? st.label : 'Photo enregistrée'}</div></div></div>
      <p class="h-sub">${d.pool.name}</p>
    </section>
    ${shown.length ? html`<section class="card"><div class="tiles">${shown.map((p) => {
      const c = classify(all[p.key], bands[p.key]);
      return html`<div class="tile"><span class="dot ${c || 'none'}" title="${COLOR_LABEL[c] || 'Informatif'}"></span>
        <span class="t-label">${p.label}</span><span class="t-value">${fmt(all[p.key])} <small>${p.unit}</small></span></div>`;
    })}</div></section>` : ''}
    <section class="card"><h2>${icon('drop', 20)} Conseils</h2>
      ${Object.keys(fresh).length ? '' : html`<p class="muted">D'après les dernières valeurs connues (cette mesure ne contient qu'une photo).</p>`}
      ${advice.length ? html`<ul class="advice">${advice.map((a) => html`<li class="adv-${a.level}"><strong>${a.title}</strong><p>${a.text}</p>
        ${a.dose && a.dose.quantity ? html`<p class="dose">Dose indicative : <strong>${String(a.dose.quantity).replace('.', ',')} ${a.dose.unit}</strong>${a.dose.product_name ? ` de ${a.dose.product_name}` : ''}</p>` : ''}</li>`)}</ul>`
        : html`<p>✅ Rien à corriger.</p>`}
    </section>
    ${dose ? html`<button class="accent block" data-on="click:treat">${icon('flask', 20)} Noter un traitement</button>` : ''}
    <div class="row" style="margin-top:.6rem"><button class="secondary grow" data-on="click:home">${icon('home', 20)} Retour à l'accueil</button></div>`);
  bind(el, {
    treat: () => app.go('treatment', { poolId, prefill: dose }),
    home: () => app.go('pool', { poolId }),
  });
}
