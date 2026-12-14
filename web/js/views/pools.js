import { html, mount, bind, formData, showError } from '../dom.js';
import { EQUIPMENT_LABELS } from './settings.js';
import { loadImages } from './photo.js';
import { smartCards } from './smart.js';
import { PARAMS, SOURCES, COLOR_LABEL, fmt, age } from '../params.js';
import { TASK_STATUS, SEASON_STATES, isWinter, frDay } from '../labels.js';
import { seasonCard, showSeasonCard, iopoolLine } from './season.js';
import { icon } from '../icons.js';
import { waterStatus, gaugePos } from '../status.js';

const ROLE_LABEL = { admin: 'Admin', user: 'Utilisateur', reader: 'Lecture seule' };
export const roleLabel = (r) => ROLE_LABEL[r] || r;

const OV_KEYS = [['ph', 'pH', ''], ['fc', 'Chlore', ''], ['temp', 'Eau', ' °C'], ['orp', 'Redox', ' mV']];
const WORST = { red: 'À corriger', orange: 'À surveiller', green: 'Eau correcte' };

/** Carte d'une piscine dans la liste ; o = résumé du serveur (null tant qu'il n'est pas arrivé). */
function poolCard(p, o, last) {
  return html`<div class="card link pool-card ${p.id === last ? 'highlight' : ''}" role="button" tabindex="0" aria-label="Ouvrir ${p.name}" data-on="click:open" data-id="${p.id}">
    <div class="row"><strong class="grow">${p.name}</strong> <span class="pill">${roleLabel(p.role)}</span></div>
    ${!o ? '' : html`
      <p class="ov-line">${o.worst ? html`<span class="dot ${o.worst}"></span> ${WORST[o.worst]}` : html`<span class="muted">Aucune mesure</span>`}
        ${o.season_state !== 'in_service' ? html` · <span class="pill">${isWinter(o.season_state) ? '❄️' : '🌱'} ${SEASON_STATES[o.season_state].replace(/ \(.*\)$/, '')}</span>` : ''}</p>
      ${Object.keys(o.values).length ? html`<p class="ov-values">${OV_KEYS.filter(([k]) => o.values[k]).map(([k, label, unit]) => html`<span class="ov-v"><span class="dot ${o.values[k].color || 'none'}"></span>${label} ${fmt(o.values[k].value)}${unit}</span>`)}
        ${o.last_at ? html`<small class="muted"> · ${age(o.last_at)}</small>` : ''}</p>` : ''}
      ${o.overdue ? html`<p class="ov-late">⚠️ ${o.overdue} tâche(s) en retard</p>` : o.due ? html`<p class="muted small">${o.due} tâche(s) à faire bientôt</p>` : ''}
      ${o.iopool_problem ? html`<p class="muted small">Sonde iopool à vérifier</p>` : ''}`}
  </div>`;
}

export function poolsView(el, app) {
  const { pools } = app.state.me;
  const last = localStorage.getItem('pm.lastPool');
  mount(el, html`<h1>Mes piscines</h1>
    ${pools.length ? '' : html`<p class="notice">Aucune piscine pour l'instant. Créez la vôtre ou attendez une invitation.</p>`}
    <div id="ov-sum"></div>
    <div id="ov-list">${pools.map((p) => poolCard(p, null, last))}</div>
    <details class="card"><summary>Créer une piscine</summary>
      <form data-on="submit:create">
        <label for="name">Nom</label><input id="name" name="name" maxlength="60" required>
        <label for="volume">Volume (m³)</label><input id="volume" name="volume_m3" type="number" inputmode="decimal" min="1" max="2000" step="0.1" required>
        <p class="error" id="err"></p>
        <button type="submit">Créer</button>
      </form>
    </details>`);
  // Vue d'ensemble : l'état de chaque piscine arrive ensuite (un seul appel au serveur).
  if (pools.length) {
    app.api.call('poolsOverview', {}).then((ov) => {
      if (!Array.isArray(ov) || !el.querySelector('#ov-list')) return;
      const by = Object.fromEntries(ov.map((o) => [o.id, o]));
      const list = el.querySelector('#ov-list');
      mount(list, html`${pools.map((p) => poolCard(p, by[p.id] || null, last))}`);
      bind(list, { open: (e, node) => app.openPool(node.dataset.id) });
      if (pools.length > 1) {
        const fix = ov.filter((o) => o.worst === 'red' || o.worst === 'orange').length, late = ov.reduce((n, o) => n + o.overdue, 0);
        mount(el.querySelector('#ov-sum'), html`<p class="muted">${ov.length} piscines · ${fix ? `${fix} à corriger` : 'eau correcte partout'} · ${late ? `${late} tâche(s) en retard` : 'aucune tâche en retard'}</p>`);
      }
    }, () => { /* la liste simple reste affichée */ });
  }
  el.querySelectorAll('.pool-card').forEach((c) => c.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); c.click(); }
  }));
  bind(el, {
    open: (e, node) => app.openPool(node.dataset.id),
    async create(e) {
      const f = formData(e.target);
      try {
        const p = await app.api.call('createPool', { name: f.name.trim(), volume_m3: Number(f.volume_m3) });
        await app.boot(p.id);
      } catch (err) { showError(el, err.message); }
    },
  });
}

export async function poolHomeView(el, app, { poolId }) {
  const p = app.state.me.pools.find((x) => x.id === poolId);
  if (!p) return app.go('pools');
  // Affichage immédiat du nom, les détails arrivent ensuite.
  mount(el, html`<section class="hero none"><h1 class="h-pool">${p.name}</h1><div class="h-label skeleton">…</div><p class="h-sub">Chargement…</p></section>`);
  let d = null;
  try { d = await app.api.call('getPoolDetails', { poolId }); } catch (e) { if (e.code === 'UNAUTHENTICATED') return; }
  const pool = d?.pool || {};
  const eq = d?.equipment || {};
  const summary = Object.entries(EQUIPMENT_LABELS)
    .filter(([k]) => eq[k] && eq[k].subtype !== 'none')
    .map(([k, [label, subs]]) => `${label} : ${subs[eq[k].subtype] || eq[k].subtype}`);
  const latest = d?.latest || {};
  // Tâches à afficher : en retard et bientôt, puis les prochaines (5 au plus).
  const tasks = (d?.tasks || []).filter((t) => t.status !== 'suspended').slice(0, 5);
  const shown = PARAMS.filter((x) => latest[x.key]);
  const canWrite = p.role !== 'reader';
  const st = waterStatus(latest);
  const winter = isWinter(pool.season_state);
  const HERO_ICON = { ok: 'check', warn: 'alert', bad: 'alert', none: 'drop', unknown: 'drop' };
  const tile = (x) => {
    const l = latest[x.key];
    const band = d?.bands?.[x.key];
    const pos = gaugePos(l.value, band);
    const g0 = gaugePos(band?.g?.[0] ?? null, band), g1 = gaugePos(band?.g?.[1] ?? null, band);
    return html`<div class="tile"><span class="dot ${l.color || 'none'}" title="${COLOR_LABEL[l.color] || 'Informatif'}"></span>
      <span class="t-label">${x.label}</span>
      <span class="t-value">${fmt(l.value)} <small>${x.unit}</small></span>
      ${pos === null ? '' : html`<span class="gauge" style="--g0:${g0 ?? 0}%;--g1:${g1 ?? 100}%" aria-hidden="true"><i style="left:${pos}%"></i></span>`}
      <small class="muted">${age(l.taken_at)} · ${SOURCES[l.source] || l.source}</small></div>`;
  };
  mount(el, html`<section class="hero ${st.level}">
      <div class="h-top"><span class="h-icon">${icon(HERO_ICON[st.level], 26)}</span>
        <div><h1 class="h-pool">${p.name}</h1><div class="h-label">${st.label}</div></div></div>
      <p class="h-sub">${st.lastAt ? `Dernière mesure ${age(st.lastAt)}` : (canWrite ? 'Faites une première mesure avec le bouton ＋ en bas.' : 'Pas encore de mesure.')}
        ${pool.season_state && pool.season_state !== 'in_service' ? html` <span class="pill">${winter ? '❄️' : '🌱'} ${SEASON_STATES[pool.season_state].replace(/ \(.*\)$/, '')}</span>` : ''}</p>
    </section>
    <p class="error" id="err"></p>
    <div id="now"></div>
    ${winter ? html`<div id="season"></div>` : ''}
    <section class="card"><h2>${icon('drop', 20)} Valeurs</h2>
      ${shown.length ? html`<div class="tiles">${shown.map(tile)}</div>` : html`<p class="muted">Aucune mesure pour l'instant.</p>`}
      ${latest.aspect ? html`<p>Aspect : ${latest.aspect.value}</p>` : ''}
      ${iopoolLine(d?.iopool, canWrite)}
    </section>
    ${tasks.length ? html`<section class="card"><h2>${icon('task', 20)} Tâches</h2><ul class="tasks">${tasks.map((t) => html`<li class="st-${t.status}">
      <span class="grow"><strong>${t.title}</strong><br><small>${TASK_STATUS[t.status]} · ${frDay(t.next_due)}</small></span>
      ${canWrite ? html`<button class="tick" aria-label="Fait : ${t.title}" title="Marquer comme fait" data-on="click:done" data-id="${t.id}">${icon('check', 20)}</button>` : ''}
    </li>`)}</ul></section>` : ''}
    ${winter ? '' : html`<div id="season"></div>`}
    <div id="wx"></div>
    <div id="filt"></div>
    <div id="advice"></div>
    ${canWrite ? html`<div class="quick">
      <button data-on="click:go" data-view="treatment">${icon('flask', 20)} + Traitement</button>
      <button data-on="click:go" data-view="maintenance">${icon('wrench', 20)} + Entretien</button></div>` : ''}
    <details class="card"><summary>Fiche du bassin</summary>
      ${pool.photo_id ? html`<img class="photo" alt="Photo de la piscine" data-attachment="${pool.photo_id}">` : ''}
      <p>Votre rôle : <span class="pill">${roleLabel(p.role)}</span>
      ${pool.volume_m3 ? html` · Volume : <strong>${String(pool.volume_m3).replace('.', ',')} m³</strong>` : ''}</p>
      ${summary.length ? html`<ul>${summary.map((t) => html`<li>${t}</li>`)}</ul>` : html`<p class="muted">Équipements non renseignés.</p>`}
    </details>`);
  bind(el, {
    measure: () => app.go('measure', { poolId }),
    go: (e, n) => app.go(n.dataset.view, { poolId }),
    async done(e, n) {
      try { await app.api.call('completeTask', { poolId, id: n.dataset.id }); await poolHomeView(el, app, { poolId }); } catch (x) { showError(el, x.message); }
    },
    async iosync() {
      try {
        const r = await app.api.call('iopoolSync', { poolId });
        if (!r.imported) showError(el, 'Pas de nouvelle mesure iopool.');
        else await poolHomeView(el, app, { poolId });
      } catch (x) { showError(el, x.message); }
    },
    history: () => app.go('history', { poolId }),
    settings: () => app.go('settings', { poolId }),
    members: () => app.go('members', { poolId }),
    back: () => app.go('pools'),
  });
  if (d && showSeasonCard(pool.season_state)) seasonCard(el.querySelector('#season'), app, poolId, d, canWrite);
  if (d) smartCards({ now: el.querySelector('#now'), wx: el.querySelector('#wx'), advice: el.querySelector('#advice'), filt: el.querySelector('#filt') },
    app, poolId, { ...d, role: p.role }, canWrite);
  loadImages(el, app, poolId);
}
