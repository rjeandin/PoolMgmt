import { html, mount, bind, formData, showError } from '../dom.js';
import { loadImages } from './photo.js';
import { smartCards } from './smart.js';
import { PARAMS, SOURCES, COLOR_LABEL, fmt, age, fmtQ } from '../params.js';
import { TASK_STATUS, SEASON_STATES, isWinter, frDay } from '../labels.js';
import { seasonCard, showSeasonCard, iopoolLine } from './season.js';
import { homeLayout, loadPrefs, arrangeHome } from '../homelayout.js';
import { icon, badge, PARAM_ICON, emptyState } from '../icons.js';
import { waterStatus, gaugePos } from '../status.js';
import { healthModel, healthTop, taylorCard, chlorineCard, algaeCard } from './healthcards.js';
import { sparkPath, trend } from '../health.js';
import { followUpCard } from './followup.js';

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
      ${Object.keys(o.values).length ? html`<p class="ov-values">${OV_KEYS.filter(([k]) => o.values[k]).map(([k, label, unit]) => html`<span class="ov-v"><span class="dot ${o.values[k].color || 'none'}"></span>${label} ${fmtQ(o.values[k].value, o.values[k].qualifier)}${unit}</span>`)}
        ${o.last_at ? html`<small class="muted"> · ${age(o.last_at)}</small>` : ''}</p>` : ''}
      ${o.overdue ? html`<p class="ov-late">⚠️ ${o.overdue} tâche(s) en retard</p>` : o.due ? html`<p class="muted small">${o.due} tâche(s) à faire bientôt</p>` : ''}
      ${o.iopool_problem ? html`<p class="muted small">Sonde iopool à vérifier</p>` : ''}`}
  </div>`;
}

export function poolsView(el, app) {
  const { pools } = app.state.me;
  const last = localStorage.getItem('pm.lastPool');
  mount(el, html`<h1>Mes piscines</h1>
    ${pools.length ? '' : emptyState('pools', 'Aucune piscine pour l\'instant. Créez la vôtre ci-dessous ou attendez une invitation.')}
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

const ARROW = { 1: '↗', '-1': '↘', 0: '→' };

/** Carte bâche et abri : état et boutons pour le changer (une ligne d'entretien est notée). */
function coverCard(m, canWrite) {
  if (!m.cover && !m.shelter) return html``;
  const since = (x) => (x ? ` depuis ${age(x.since)}` : '');
  return html`<section class="card" id="couverture"><h2>${badge('cover')} Bâche et abri</h2>
    <ul class="kv">
      ${m.cover ? html`<li><span class="grow">Bâche${m.cover.opaque ? ' opaque' : ''}<br><small class="muted">${m.cover.known ? (m.cover.on ? 'Posée' : 'Retirée') + since(m.coverState) : 'État non renseigné'}</small></span>
        ${canWrite ? html`<button class="small secondary" data-on="click:toggle" data-t="${m.cover.on ? 'cover_off' : 'cover_on'}">${m.cover.on ? 'Retirer' : 'Poser'}</button>` : ''}</li>` : ''}
      ${m.shelter ? html`<li><span class="grow">Abri<br><small class="muted">${m.shelter.known ? (m.shelter.closed ? 'Fermé' : 'Ouvert') + since(m.shelterState) : 'État non renseigné (supposé fermé)'}</small></span>
        ${canWrite ? html`<button class="small secondary" data-on="click:toggle" data-t="${m.shelter.closed ? 'shelter_open' : 'shelter_close'}">${m.shelter.closed ? 'Ouvrir' : 'Fermer'}</button>` : ''}</li>` : ''}
    </ul>
    <p class="muted small">${m.cover?.on && m.cover.opaque ? 'Bâche opaque posée : la lumière ne passe plus, les algues ne peuvent pas se développer ; l\'eau se réchauffe et s\'évapore beaucoup moins.' : ''}
      ${m.shelter?.closed ? 'Abri fermé : effet de serre (eau plus chaude, chlore protégé du soleil) ; aérez par forte chaleur.' : ''}</p>
  </section>`;
}

/** Température de l'eau prévue (7 jours). */
function forecastCard(fc) {
  if (!fc || fc.status !== 'ok' || !fc.days.length) return html``;
  const vs = fc.days.map((x) => x.value), lo = Math.floor(Math.min(...vs, fc.last.value)), hi = Math.ceil(Math.max(...vs, fc.last.value));
  const span = Math.max(1, hi - lo);
  return html`<section class="card" id="prevision"><h2>${badge('thermo')} Température de l'eau prévue</h2>
    <div class="bars7">${fc.days.map((x) => html`<div><small>${String(x.value).replace('.', ',')}°</small><i style="height:${Math.round(20 + ((x.value - lo) / span) * 60)}%"></i><small class="muted">${frDay(x.day).split(' ')[0]}</small></div>`)}</div>
    <p class="muted small">Depuis le relevé du ${frDay(fc.last.day)} (${String(fc.last.value).replace('.', ',')} °C), selon la météo, l'abri et la bâche${fc.calibrated ? ', modèle recalé sur vos relevés' : ''}.</p>
  </section>`;
}

export async function poolHomeView(el, app, { poolId }) {
  const p = app.state.me.pools.find((x) => x.id === poolId);
  if (!p) return app.go('pools');
  // Affichage immédiat du nom, les détails arrivent ensuite.
  mount(el, html`<section class="hero none"><h1 class="h-pool">${p.name}</h1><div class="h-label skeleton">…</div><p class="h-sub">Chargement…</p></section>`);
  let d = null;
  try { d = await app.api.call('getPoolDetails', { poolId }); } catch (e) { if (e.code === 'UNAUTHENTICATED') return; }
  const pool = d?.pool || {};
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
      <span class="t-label"><span class="t-ic">${icon(PARAM_ICON[x.key] || 'drop', 16)}</span>${x.label}</span>
      <span class="t-value">${fmtQ(l.value, l.qualifier)} <small>${x.unit}</small> <span class="trend" data-trend="${x.key}"></span></span>
      ${pos === null ? '' : html`<span class="gauge" style="--g0:${g0 ?? 0}%;--g1:${g1 ?? 100}%" aria-hidden="true"><i style="left:${pos}%"></i></span>`}
      <span class="spark" data-spark="${x.key}" aria-hidden="true"></span>
      <small class="muted">${age(l.taken_at)} · ${SOURCES[l.source] || l.source}</small></div>`;
  };
  const m = d ? healthModel(d) : null;
  if (m) { m.coverState = d.cover_state; m.shelterState = d.shelter_state; }
  mount(el, html`<section class="hero ${st.level}">
      <div class="h-top"><span class="h-icon">${icon(HERO_ICON[st.level], 26)}</span>
        <div><h1 class="h-pool">${p.name}</h1><div class="h-label">${st.label}</div></div></div>
      <p class="h-sub">${st.lastAt ? `Dernière mesure ${age(st.lastAt)}` : (canWrite ? 'Faites une première mesure avec le bouton ＋ en bas.' : 'Pas encore de mesure.')}
        ${pool.season_state && pool.season_state !== 'in_service' ? html` <span class="pill">${winter ? '❄️' : '🌱'} ${SEASON_STATES[pool.season_state].replace(/ \(.*\)$/, '')}</span>` : ''}</p>
    </section>
    <p class="error" id="err"></p>
    <div id="home-cards">
    <div data-card="health" id="health"></div>
    <div data-card="now" id="now"></div>
    <div data-card="follow" id="follow"></div>
    <div data-card="season" id="season"></div>
    <div data-card="values"><section class="card"><h2>${badge('drop')} Valeurs</h2>
      ${shown.length ? html`<div class="tiles">${shown.map(tile)}</div>` : emptyState('drop', canWrite ? 'Aucune mesure pour l\'instant : touchez ＋ en bas pour la première.' : 'Aucune mesure pour l\'instant.')}
      ${latest.aspect ? html`<p>Aspect : ${latest.aspect.value}</p>` : ''}
      ${iopoolLine(d?.iopool, canWrite)}
    </section></div>
    <div data-card="cover">${m ? coverCard(m, canWrite) : ''}</div>
    <div data-card="algae" id="algae"></div>
    <div data-card="tasks">${tasks.length ? html`<section class="card"><h2>${badge('task')} Tâches</h2><ul class="tasks">${tasks.map((t) => html`<li class="st-${t.status}">
      <span class="grow"><strong>${t.title}</strong><br><small>${TASK_STATUS[t.status]} · ${frDay(t.next_due)}</small></span>
      ${canWrite ? html`<button class="tick" aria-label="Fait : ${t.title}" title="Marquer comme fait" data-on="click:done" data-id="${t.id}">${icon('check', 20)}</button>` : ''}
    </li>`)}</ul></section>` : ''}</div>
    <div data-card="taylor" id="taylor"></div>
    <div data-card="chlore" id="chlore-slot"></div>
    <div data-card="wx" id="wx"></div>
    <div data-card="wtemp" id="wtemp"></div>
    <div data-card="filt" id="filt"></div>
    <div data-card="advice" id="advice"></div>
    </div>`);
  arrangeHome(el, homeLayout(pool.season_state, loadPrefs()));
  bind(el, {
    go: (e, n) => app.go(n.dataset.view, { poolId }),
    async done(e, n) {
      try { await app.api.call('completeTask', { poolId, id: n.dataset.id }); await poolHomeView(el, app, { poolId }); } catch (x) { showError(el, x.message); }
    },
    async toggle(e, n) {
      try { await app.api.call('addMaintenance', { poolId, maintenance: { type: n.dataset.t } }); await poolHomeView(el, app, { poolId }); } catch (x) { showError(el, x.message); }
    },
    async iosync() {
      try {
        const r = await app.api.call('iopoolSync', { poolId });
        if (!r.imported) showError(el, 'Pas de nouvelle mesure iopool.');
        else await poolHomeView(el, app, { poolId });
      } catch (x) { showError(el, x.message); }
    },
  });
  if (!d) return;
  const drawHealth = (days, filt) => {
    const hm = healthModel(d, { days, filtration: filt && filt.hours ? { needed: filt.hours, planned: pool.filtration_min_hours ?? null } : null });
    const hEl = el.querySelector('#health'), aEl = el.querySelector('#algae');
    if (!hEl || !hEl.isConnected) return;
    healthTop(hEl, hm);
    if (!winter && Object.keys(hm.v).length) algaeCard(aEl, hm.risk); else mount(aEl, html``);
  };
  drawHealth(null, null);
  taylorCard(el.querySelector('#taylor'), m.v);
  chlorineCard(el.querySelector('#chlore-slot'), m.v, d.regime);
  if (showSeasonCard(pool.season_state)) seasonCard(el.querySelector('#season'), app, poolId, d, canWrite);
  smartCards({ now: el.querySelector('#now'), wx: el.querySelector('#wx'), advice: el.querySelector('#advice'), filt: el.querySelector('#filt'), onDraw: drawHealth,
    onFollowUp: (f) => followUpCard(el.querySelector('#follow'), app, poolId, f, pool.volume_m3, canWrite) },
    app, poolId, { ...d, role: p.role }, canWrite);
  if (!winter && typeof pool.latitude === 'number') {
    app.api.call('waterForecast', { poolId }).then((fc) => { const w = el.querySelector('#wtemp'); if (w?.isConnected) mount(w, forecastCard(fc)); }, () => {});
  }
  // Mini-courbes des 14 derniers jours.
  const from = new Date(Date.now() - 14 * 86400000).toISOString();
  app.api.call('listMeasurements', { poolId, from }).then((list) => {
    if (!el.isConnected) return;
    for (const x of shown) {
      const pts = list.filter((r) => typeof r.values?.[x.key] === 'number' && !r.qualifiers?.[x.key]).map((r) => ({ t: Date.parse(r.taken_at), v: r.values[x.key] })).sort((a, b) => a.t - b.t);
      const path = sparkPath(pts);
      const sp = el.querySelector(`[data-spark="${x.key}"]`), tr = el.querySelector(`[data-trend="${x.key}"]`);
      if (sp && path) mount(sp, html`<svg viewBox="0 0 80 22" width="80" height="22"><path d="${path}"/></svg>`);
      if (tr && pts.length >= 2) { const k = trend(pts); tr.textContent = ARROW[k]; tr.title = k > 0 ? 'En hausse sur 14 jours' : k < 0 ? 'En baisse sur 14 jours' : 'Stable sur 14 jours'; }
    }
  }, () => {});
  loadImages(el, app, poolId);
}
