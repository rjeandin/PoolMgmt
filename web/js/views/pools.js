import { html, mount, bind, formData, showError } from '../dom.js';
import { EQUIPMENT_LABELS } from './settings.js';
import { loadImages } from './photo.js';
import { smartCards } from './smart.js';
import { PARAMS, SOURCES, COLOR_LABEL, fmt, age } from '../params.js';
import { TASK_STATUS, SEASON_STATES, isWinter, frDay } from '../labels.js';
import { seasonCard, showSeasonCard, iopoolLine } from './season.js';

const ROLE_LABEL = { admin: 'Admin', user: 'Utilisateur', reader: 'Lecture seule' };
export const roleLabel = (r) => ROLE_LABEL[r] || r;

const OV_KEYS = [['ph', 'pH', ''], ['fc', 'Chlore', ''], ['temp', 'Eau', ' °C'], ['orp', 'Redox', ' mV']];
const WORST = { red: 'À corriger', orange: 'À surveiller', green: 'Eau correcte' };

/** Carte d'une piscine dans la liste ; o = résumé du serveur (null tant qu'il n'est pas arrivé). */
function poolCard(p, o, last) {
  return html`<div class="card link pool-card ${p.id === last ? 'highlight' : ''}" data-on="click:open" data-id="${p.id}">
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
  mount(el, html`<h1>${p.name}</h1><section class="card"><p class="skeleton">Chargement…</p></section>`);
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
  mount(el, html`<h1>${p.name}</h1>
    ${pool.photo_id ? html`<img class="photo" alt="Photo de la piscine" data-attachment="${pool.photo_id}">` : ''}
    ${pool.season_state && pool.season_state !== 'in_service' ? html`<p class="pill">${isWinter(pool.season_state) ? '❄️' : '🌱'} ${SEASON_STATES[pool.season_state]}</p>` : ''}
    <p class="error" id="err"></p>
    <div class="row big-actions">
      ${canWrite ? html`<button data-on="click:measure">+ Mesure</button><button data-on="click:go" data-view="treatment">+ Traitement</button><button data-on="click:go" data-view="maintenance">+ Entretien</button>` : ''}
      <button class="secondary" data-on="click:go" data-view="journal">Journal</button>
      <button class="secondary" data-on="click:history">Historique</button>
    </div>
    ${tasks.length ? html`<section class="card"><h2>Tâches</h2><ul class="tasks">${tasks.map((t) => html`<li class="st-${t.status}">
      <span class="grow"><strong>${t.title}</strong><br><small>${TASK_STATUS[t.status]} · ${frDay(t.next_due)}</small></span>
      ${canWrite ? html`<button class="small" aria-label="Fait : ${t.title}" data-on="click:done" data-id="${t.id}">Fait</button>` : ''}
    </li>`)}</ul></section>` : ''}
    <section class="card"><h2>Dernières valeurs</h2>
      ${shown.length ? html`<div class="tiles">${shown.map((x) => {
        const l = latest[x.key];
        return html`<div class="tile"><span class="dot ${l.color || 'none'}" title="${COLOR_LABEL[l.color] || 'Informatif'}"></span>
          <span class="t-label">${x.label}</span>
          <span class="t-value">${fmt(l.value)} <small>${x.unit}</small></span>
          <small class="muted">${age(l.taken_at)} · ${SOURCES[l.source] || l.source}</small></div>`;
      })}</div>` : html`<p class="muted">Aucune mesure pour l'instant.${canWrite ? ' Appuyez sur « + Mesure ».' : ''}</p>`}
      ${latest.aspect ? html`<p>Aspect : ${latest.aspect.value}</p>` : ''}
      ${iopoolLine(d?.iopool, canWrite)}
    </section>
    <div id="season"></div>
    <div id="smart"></div>
    <section class="card"><p>Votre rôle : <span class="pill">${roleLabel(p.role)}</span>
      ${pool.volume_m3 ? html` · Volume : <strong>${String(pool.volume_m3).replace('.', ',')} m³</strong>` : ''}</p>
      ${summary.length ? html`<ul>${summary.map((t) => html`<li>${t}</li>`)}</ul>` : html`<p class="muted">Équipements non renseignés.</p>`}
      <div class="row"><button class="secondary" data-on="click:settings">Paramètres</button><button class="secondary" data-on="click:members">Membres</button>
      ${app.state.me.pools.length > 1 ? html`<button class="secondary" data-on="click:back">Toutes les piscines</button>` : ''}</div>
    </section>`);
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
  if (d) smartCards(el.querySelector('#smart'), app, poolId, { ...d, role: p.role }, canWrite);
  loadImages(el, app, poolId);
}
