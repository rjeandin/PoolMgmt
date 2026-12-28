import { html, mount, bind, formData, showError } from '../dom.js';
import { icon, themeOf, badge } from '../icons.js';
import { computeVolume, parseNum, SHAPE_FIELDS } from '../volume.js';
import { photoPicker, bindPhotoPickers, loadImages } from './photo.js';
import { geocode } from '../weather.js';
import { importCard, bindImport } from './importcard.js';
import { measurementsCsv, treatmentsCsv, maintenanceCsv, downloadCsv, safeName } from '../csv.js';
import { PARAMS, fmt } from '../params.js';
import { suggestedReminders } from '../reminders.js';
import { TASK_TYPES, TASK_SEASONS, SEASON_STATES, CHECKLISTS, TASK_STATUS, WEEKDAYS, frDay } from '../labels.js';


export const EQUIPMENT_LABELS = {
  cover: ['Couverture', { none: 'Aucune', bubble: 'Bâche à bulles', bubble_opaque: 'Bâche à bulles opaque', shutter: 'Volet', winter: "Bâche d'hiver" }],
  shelter: ['Abri', { none: 'Aucun', low: 'Abri bas', mid: 'Abri mi-haut', high: 'Abri haut' }],
  robot: ['Robot', { none: 'Aucun', robot: 'Robot' }],
  heat_pump: ['Pompe à chaleur', { none: 'Aucune', simple: 'Simple', reversible: 'Réversible' }],
  ph_regulation: ['Régulation pH automatique', { none: 'Aucune', dosing_pump: 'Pompe doseuse + bidon' }],
  treatment: ['Traitement principal', { active_oxygen_liquid: 'Oxygène actif liquide', chlorine_tablets: 'Chlore stabilisé (galets, dichlore)', chlorine_liquid: 'Chlore non stabilisé (liquide, hypochlorite)', chlorine_dosing: 'Chlore non stabilisé (pompe doseuse)', salt_electrolysis: 'Électrolyse au sel', bromine: 'Brome', other: 'Autre' }],
};

const EQUIPMENT_ICON = { cover: 'cover', shelter: 'shelter', robot: 'robot', heat_pump: 'heatpump', ph_regulation: 'jug', treatment: 'flask' };

export const CATEGORY_LABELS = {
  ph_minus: 'pH−', ph_plus: 'pH+', chlorine_liquid: 'Chlore liquide (non stabilisé)', chlorine_calhypo: 'Chlore choc non stabilisé', chlorine_shock: 'Chlore choc stabilisé', chlorine_slow: 'Chlore lent stabilisé', active_oxygen: 'Oxygène actif',
  active_oxygen_activator: 'Activateur oxygène actif', alkalinity_plus: 'TAC+', algaecide: 'Anti-algues', flocculant: 'Floculant',
  phosphate_remover: 'Anti-phosphates', sequestrant: 'Séquestrant', other: 'Autre',
};
const FORM_LABELS = { liquid: 'Liquide', powder: 'Poudre', tablet: 'Galets', other: 'Autre' };
const DAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

/** Rubriques des paramètres : [clé, icône, couleur, titre, résumé(d)]. */
const SECTIONS = [
  ['general', 'pools', '', 'Bassin', (d) => [d.pool.name, d.pool.address].filter(Boolean).join(' · ') || 'Nom, localisation, filtration, photo'],
  ['volume', 'calc', 'teal', 'Volume', (d) => (d.pool.volume_m3 ? `${String(d.pool.volume_m3).replace('.', ',')} m³` : 'Calculateur de volume')],
  ['equipment', 'wrench', 'grey', 'Équipements et traitement', () => 'Bâche, abri, robot, pompe à chaleur, chlore stabilisé ou non…'],
  ['season', 'snow', '', 'Saison', (d) => SEASON_STATES[d.pool.season_state || 'in_service']],
  ['products', 'flask', 'orange', 'Produits', (d) => `${(d.products || []).length} produit(s)`],
  ['targets', 'target', 'teal', 'Plages', () => 'Valeurs cibles (vert, orange)'],
  ['tasks', 'task', '', 'Tâches', (d) => `${(d.tasks || []).length} tâche(s) périodique(s)`],
  ['probe', 'probe', 'grey', 'Sonde iopool', (d) => (d.iopool?.linked ? `Associée : ${d.iopool.title}` : d.iopool?.has_key ? 'Clé enregistrée, bassin à choisir' : 'Non configurée'), true],
  ['data', 'download', 'red', 'Données', () => 'Importer des relevés, exporter, supprimer la piscine', true],
];

/** Groupes de l'onglet Piscine. */
const GROUPS = [
  ['Le bassin', ['general', 'volume', 'equipment']],
  ['Le traitement', ['products', 'targets']],
  ['Le suivi', ['season', 'tasks', 'probe']],
  ['Administration', ['data']],
];

export async function settingsView(el, app, { poolId, tab = '' }) {
  const d = await app.api.call('getPoolDetails', { poolId });
  const admin = d.role === 'admin';
  const ctx = { el, app, poolId, d, admin, section: tab, reload: (t = tab) => settingsView(el, app, { poolId, tab: t }) };
  const sec = SECTIONS.find((x) => x[0] === tab);
  if (!sec) {
    const eq = d.equipment || {};
    const summary = Object.entries(EQUIPMENT_LABELS).filter(([k]) => eq[k] && eq[k].subtype !== 'none')
      .map(([k, [label, subs]]) => `${label} : ${subs[eq[k].subtype] || eq[k].subtype}`);
    const ROLE = { admin: 'Admin', user: 'Utilisateur', reader: 'Lecture seule' };
    mount(el, html`<h1>${d.pool.name}</h1>
      <section class="card fiche">
        ${d.pool.photo_id ? html`<img class="photo" alt="Photo de la piscine" data-attachment="${d.pool.photo_id}">` : ''}
        <p>Votre rôle : <span class="pill">${ROLE[d.role] || d.role}</span>${d.pool.volume_m3 ? html` · <strong>${String(d.pool.volume_m3).replace('.', ',')} m³</strong>` : ''}
          ${d.pool.filtration_min_hours ? html` · filtration ${d.pool.filtration_min_hours} h min.` : ''}</p>
        ${summary.length ? html`<ul>${summary.map((t) => html`<li>${t}</li>`)}</ul>` : html`<p class="muted">Équipements non renseignés.</p>`}
      </section>
      ${admin ? '' : html`<p class="notice">Lecture seule : seuls les admins de la piscine modifient ces paramètres.</p>`}
      ${GROUPS.map(([g, keys]) => {
        const rows = keys.map((k) => SECTIONS.find((x) => x[0] === k)).filter((x) => x && (admin || !x[5]));
        const members = g === 'Administration';
        if (!rows.length && !members) return '';
        return html`<p class="section-title">${g}</p>
      <ul class="list-menu">${rows.map(([k, ic, color, label, sum]) => html`<li><button data-on="click:tab" data-tab="${k}" aria-label="${label}" aria-describedby="lm-${k}">
        <span class="lm-icon t-${themeOf(ic)}">${icon(ic, 20)}</span><span class="lm-text">${label}<small id="lm-${k}">${sum(d)}</small></span><span class="lm-chev">${icon('chev', 18)}</span></button></li>`)}
        ${members ? html`<li><button data-on="click:members" aria-label="Membres" aria-describedby="lm-members"><span class="lm-icon t-${themeOf('users')}">${icon('users', 20)}</span>
          <span class="lm-text">Membres<small id="lm-members">${admin ? 'Inviter, changer les rôles' : 'Qui a accès à cette piscine'}</small></span><span class="lm-chev">${icon('chev', 18)}</span></button></li>` : ''}</ul>`;
      })}`);
    bind(el, { tab: (e, n) => ctx.reload(n.dataset.tab), members: () => app.go('members', { poolId }) });
    loadImages(el, app, poolId);
    return;
  }
  mount(el, html`<button class="back" data-on="click:home">${icon('back', 18)} ${d.pool.name}</button>
    <h1>${sec[3]}</h1>
    ${admin ? '' : html`<p class="notice">Lecture seule : seuls les admins de la piscine modifient ces paramètres.</p>`}
    <p class="error" id="err"></p>
    <div id="tab"></div>`);
  bind(el, { home: () => ctx.reload('') });
  await RENDER[['season', 'probe', 'data'].includes(tab) ? 'general' : tab](el.querySelector('#tab'), ctx);
}

const fail = (ctx) => (e) => showError(ctx.el, e.message);
/** Prix de référence affiché en € par kg ou par litre (stocké par g ou mL). */
const perBulk = (u) => ['g', 'kg', 'mL', 'L'].includes(u);
const priceLabel = (u) => (u === 'galet' ? 'Prix (€ par galet)' : u === 'dose' ? 'Prix (€ par dose)' : ['mL', 'L'].includes(u) ? 'Prix (€ par litre)' : ['g', 'kg'].includes(u) ? 'Prix (€ par kg)' : 'Prix (€ par kg ou par litre)');
const priceRef = (p) => (p.unit_price === '' || p.unit_price == null ? '' : String(Math.round(Number(p.unit_price) * (perBulk(p.stock_unit) || !p.stock_unit ? 1000 : 1) * 100) / 100).replace('.', ','));
const LOOKUP_KINDS = ['robot', 'heat_pump', 'ph_regulation', 'treatment', 'cover'];

/** Sources citées par l'IA : liens externes (http/https uniquement, contrôlés par le serveur). */
const sourcesBlock = (r) => html`<p class="notice small">${r.found === false ? "Fiche introuvable : vérifiez la référence. " : 'Champs pré-remplis (surlignés) : vérifiez puis enregistrez. '}
  ${r.sources.length ? html`Sources : ${r.sources.filter((s) => /^https?:\/\//.test(s.url)).map((s, i) => html`${i ? ', ' : ''}<a href="${s.url}" target="_blank" rel="noopener noreferrer">${s.title || new URL(s.url).hostname}</a>`)}` : 'Aucune source citée.'}</p>`;

const RENDER = {
  async tasks(root, ctx) {
    const tasks = ctx.d.tasks || [];
    const dis = ctx.admin ? '' : 'disabled';
    const form = (t) => {
      const id = t.id || 'new';
      const weekly = (t.weekdays || []).length > 0;
      return html`<form class="card task-form" data-on="submit:save" data-id="${t.id || ''}">
        ${t.id ? html`<p><span class="pill st-${t.status}">${TASK_STATUS[t.status]}</span> prochaine : ${frDay(t.next_due)}${t.last_done ? ` · faite le ${frDay(t.last_done)}` : ''}</p>` : html`<h2>${badge('task')} Nouvelle tâche</h2>`}
        <label for="tt-${id}">Intitulé</label><input id="tt-${id}" name="title" maxlength="80" required value="${t.title || ''}" ${dis}>
        <label for="ty-${id}">Type</label><select id="ty-${id}" name="type" ${dis}>${Object.entries(TASK_TYPES).map(([k, l]) => html`<option value="${k}" ${k === t.type ? 'selected' : ''}>${l}</option>`)}</select>
        <label for="te-${id}">Tous les … jours</label><input id="te-${id}" name="every_days" inputmode="numeric" value="${weekly ? '' : (t.every_days || 7)}" ${dis}>
        <p class="muted">… ou certains jours de la semaine (robot) :</p>
        <div class="row">${WEEKDAYS.map((w, i) => html`<label class="check"><input type="checkbox" name="wd" value="${i + 1}" ${(t.weekdays || []).includes(i + 1) ? 'checked' : ''} ${dis}>${w}</label>`)}</div>
        <label for="ts-${id}">Quand</label><select id="ts-${id}" name="season" ${dis}>${Object.entries(TASK_SEASONS).map(([k, l]) => html`<option value="${k}" ${k === (t.season || 'in_service') ? 'selected' : ''}>${l}</option>`)}</select>
        <label class="check"><input type="checkbox" name="email" ${t.email ? 'checked' : ''} ${dis}> Rappel par e-mail si en retard</label>
        <label class="check"><input type="checkbox" name="enabled" ${t.enabled !== false ? 'checked' : ''} ${dis}> Active</label>
        ${ctx.admin ? html`<div class="row"><button type="submit">${t.id ? 'Enregistrer' : 'Ajouter la tâche'}</button>
          ${t.id ? html`<button type="button" class="danger" data-on="click:del" data-id="${t.id}">Supprimer</button>` : ''}</div>` : ''}
      </form>`;
    };
    const sugg = ctx.admin ? suggestedReminders(ctx.d.equipment, tasks) : [];
    mount(root, html`${sugg.length ? html`<section class="card"><h2>${badge('bell')} Rappels conseillés</h2>
        <p class="muted">D'après vos équipements, ces rappels manquent :</p>
        <ul>${sugg.map((x) => html`<li><strong>${x.title}</strong> (tous les ${x.every_days} jours) <br><small class="muted">${x.why}</small></li>`)}</ul>
        <button type="button" data-on="click:addsugg">Ajouter ces ${sugg.length} rappel(s)</button></section>` : ''}
      ${tasks.map(form)}${ctx.admin ? form({}) : ''}`);
    bind(root, {
      async addsugg() {
        try {
          for (const x of sugg) await ctx.app.api.call('saveTask', { poolId: ctx.poolId, task: { title: x.title, type: x.type, season: x.season, every_days: x.every_days, weekdays: [], email: false, enabled: true } });
          ctx.reload('tasks');
        } catch (x) { fail(ctx)(x); }
      },
      async save(e, n) {
        const f = new FormData(n);
        const weekdays = f.getAll('wd').map(Number);
        const task = { id: n.dataset.id || undefined, title: f.get('title').trim(), type: f.get('type'), season: f.get('season'),
          every_days: weekdays.length ? 0 : Number(f.get('every_days')), weekdays, email: f.get('email') === 'on', enabled: f.get('enabled') === 'on' };
        try { await ctx.app.api.call('saveTask', { poolId: ctx.poolId, task }); ctx.reload('tasks'); } catch (x) { fail(ctx)(x); }
      },
      async del(e, n) {
        if (!confirm('Supprimer cette tâche ?')) return;
        try { await ctx.app.api.call('deleteTask', { poolId: ctx.poolId, id: n.dataset.id }); ctx.reload('tasks'); } catch (x) { fail(ctx)(x); }
      },
    });
  },

  async targets(root, ctx) {
    const { bands = {}, overrides = [], regime } = ctx.d;
    const dis = ctx.admin ? '' : 'disabled';
    const cell = (k, label, which, i, v) => html`<td><input aria-label="${label} ${which === 'g' ? 'vert' : 'orange'} ${i ? 'maximum' : 'minimum'}" inputmode="decimal"
      data-k="${k}" data-w="${which}" data-i="${i}" value="${v === null || v === undefined ? '' : fmt(v)}" ${dis}></td>`;
    mount(root, html`<section class="card">
      <p class="muted">Vert = correct, orange = à surveiller, au-delà = à corriger. Laisser une case vide = pas de limite de ce côté.
        ${regime === 'active_oxygen_liquid' ? ' Traitement à l\'oxygène actif : le chlore libre est informatif.' : ' Le chlore libre est calculé selon le stabilisant (CYA), sauf si vous fixez sa plage.'}</p>
      <div class="scroll"><table class="targets"><thead><tr><th>Paramètre</th><th>Vert min</th><th>Vert max</th><th>Orange min</th><th>Orange max</th><th></th></tr></thead>
      <tbody>${PARAMS.filter((p) => p.key !== 'temp').map((p) => {
        const b = bands[p.key] || { g: [null, null], o: [null, null] };
        return html`<tr><th scope="row">${p.label}${overrides.includes(p.key) ? html` <span class="pill">modifiée</span>` : ''}</th>
          ${cell(p.key, p.label, 'g', 0, b.g[0])}${cell(p.key, p.label, 'g', 1, b.g[1])}${cell(p.key, p.label, 'o', 0, b.o[0])}${cell(p.key, p.label, 'o', 1, b.o[1])}
          <td>${ctx.admin ? html`<button class="small" aria-label="Enregistrer ${p.label}" data-on="click:save" data-k="${p.key}">OK</button>
            ${overrides.includes(p.key) ? html`<button class="small secondary" aria-label="Valeurs par défaut ${p.label}" data-on="click:reset" data-k="${p.key}">↺</button>` : ''}` : ''}</td></tr>`;
      })}</tbody></table></div></section>`);
    bind(root, {
      async save(e, n) {
        const k = n.dataset.k;
        const band = { g: [null, null], o: [null, null] };
        let bad = false;
        root.querySelectorAll(`input[data-k="${k}"]`).forEach((i) => {
          const t = i.value.trim();
          const v = t === '' ? null : parseNum(t);
          if (v !== null && !Number.isFinite(v)) bad = true;
          band[i.dataset.w][Number(i.dataset.i)] = v;
        });
        if (bad) return showError(ctx.el, 'Nombre attendu');
        try { await ctx.app.api.call('setTarget', { poolId: ctx.poolId, param: k, band }); ctx.reload('targets'); } catch (x) { fail(ctx)(x); }
      },
      async reset(e, n) {
        try { await ctx.app.api.call('setTarget', { poolId: ctx.poolId, param: n.dataset.k, band: null }); ctx.reload('targets'); } catch (x) { fail(ctx)(x); }
      },
    });
  },

  async general(root, ctx) {
    const { pool } = ctx.d;
    const io = ctx.d.iopool || {};
    const cur = pool.season_state || 'in_service';
    const suggested = { in_service: 'winter', winter_active: 'restart', winter: 'restart', restart: 'in_service' }[cur];
    const todayIso = new Date().toLocaleDateString('sv-SE');
    const show = (k) => ctx.section === k;
    mount(root, html`${show('general') ? html`<section class="card">
      <form data-on="submit:save">
        <label for="pname">Nom</label><input id="pname" name="name" maxlength="60" required value="${pool.name}" ${ctx.admin ? '' : 'disabled'}>
        ${ctx.admin ? html`<button type="submit">Enregistrer le nom</button>` : ''}
      </form></section>` : ''}
      ${show('season') ? html`<section class="card"><h2>${badge('snow')} Saison</h2>
        <p>État actuel : <strong>${SEASON_STATES[cur]}</strong>${pool.season_since ? ` depuis le ${new Date(pool.season_since).toLocaleDateString('fr-FR')}` : ''}.</p>
        <p class="muted">En hivernage, les tâches « en saison » sont suspendues et les tâches d'hivernage (relevé de température) prennent le relais.</p>
        ${ctx.admin ? html`<form data-on="submit:season">
          <label for="season-to">Nouvel état</label>
          <select id="season-to" data-on="change:seasonto">${Object.entries(SEASON_STATES).filter(([k]) => k !== cur).map(([k, l]) => html`<option value="${k}" ${k === suggested ? 'selected' : ''}>${l}</option>`)}</select>
          <label for="season-date">Date du changement</label><input type="date" id="season-date" value="${todayIso}" max="${todayIso}">
          <fieldset class="checklist" id="season-list"></fieldset>
          <label for="season-note">Remarque (facultatif)</label><input id="season-note" maxlength="150">
          <button type="submit">Changer l'état</button>
        </form>` : ''}
      </section>
      <section class="card"><h2>${badge('sun')} Remise en service</h2>
        <p class="muted">Pendant l'hivernage, l'accueil estime la date où l'eau atteindra ce seuil, d'après vos relevés de température et la météo.</p>
        <p><button type="button" class="secondary small" data-on="click:guide">Ouvrir le guide de remise en service</button></p>
        <form data-on="submit:restart">
          <label for="rs-th">Seuil de température (°C)</label><input id="rs-th" inputmode="decimal" value="${String(pool.restart_threshold ?? 12).replace('.', ',')}" ${ctx.admin ? '' : 'disabled'}>
          <label for="rs-days">Alerte par e-mail, jours avant la date estimée (0 = aucune)</label><input id="rs-days" inputmode="numeric" value="${pool.restart_alert_days ?? 14}" ${ctx.admin ? '' : 'disabled'}>
          ${ctx.admin ? html`<button type="submit">Enregistrer</button>` : ''}
        </form>
      </section>
      ` : ''}
      ${show('general') ? html`<section class="card"><h2>${badge('pin')} Localisation</h2>
        <p class="muted">Sert uniquement à la météo. La position est arrondie à environ 100 m.</p>
        <p id="loc-now">${pool.latitude !== null && pool.latitude !== undefined ? html`📍 <strong>${pool.address || 'Position enregistrée'}</strong>` : html`<span class="muted">Non renseignée.</span>`}</p>
        ${ctx.admin ? html`<form data-on="submit:find" class="row">
            <input id="loc-q" class="grow" aria-label="Commune" placeholder="Commune ou code postal" maxlength="80">
            <button type="submit" class="secondary">Rechercher</button></form>
          <div id="loc-res"></div>
          <div class="row"><button type="button" class="secondary" data-on="click:gps">Utiliser ma position actuelle</button>
            ${pool.latitude !== null && pool.latitude !== undefined ? html`<button type="button" class="secondary" data-on="click:clearloc">Effacer</button>` : ''}</div>` : ''}
      </section>
      <section class="card"><h2>${badge('filter')} Filtration</h2>
        <p class="muted">Heures creuses de votre contrat d'électricité (deux plages au plus) : la filtration y est placée en priorité.</p>
        <form data-on="submit:filt">
          ${[0, 1].map((i) => { const w = (pool.offpeak || [])[i] || {}; return html`<div class="row">
            <div><label for="op-from-${i}">Heures creuses ${i + 1} : de</label><input type="time" id="op-from-${i}" value="${w.from || ''}" ${ctx.admin ? '' : 'disabled'}></div>
            <div><label for="op-to-${i}">à</label><input type="time" id="op-to-${i}" value="${w.to || ''}" ${ctx.admin ? '' : 'disabled'}></div></div>`; })}
          <label for="fmin">Durée minimale de filtration (heures par jour)</label>
          <input id="fmin" inputmode="decimal" value="${pool.filtration_min_hours ?? 2}" ${ctx.admin ? '' : 'disabled'}>
          <div class="row">
            <div><label for="pump-w">Puissance de la pompe (W)</label><input id="pump-w" inputmode="numeric" value="${pool.pump_power_w ?? ''}" placeholder="ex. 750" ${ctx.admin ? '' : 'disabled'}></div>
            <div><label for="kwh">Prix du kWh (€)</label><input id="kwh" inputmode="decimal" value="${pool.kwh_price === '' || pool.kwh_price == null ? '' : String(pool.kwh_price).replace('.', ',')}" placeholder="ex. 0,20" ${ctx.admin ? '' : 'disabled'}></div>
          </div>
          <p class="muted small">Pour estimer le coût électrique de la filtration (onglet Stock → Consommation).</p>
          ${ctx.admin ? html`<button type="submit">Enregistrer la filtration</button>` : ''}
        </form>
      </section>
      ` : ''}
      ${ctx.admin && show('probe') ? html`<section class="card"><h2>${badge('probe')} Sonde iopool</h2>
        <p>${io.linked ? html`Bassin associé : <strong>${io.title}</strong>${io.last_at ? ` · dernière mesure ${new Date(io.last_at).toLocaleString('fr-FR')}` : ''}${io.status && io.status !== 'ok' ? html`<br><span class="error">${io.status}</span>` : ''}`
          : io.has_key ? html`<strong>Clé enregistrée ✓</strong> Il reste à choisir le bassin : touchez « Choisir le bassin ».` : html`<span class="muted">Non configurée.</span>`}</p>
        ${io.has_key ? html`<p class="muted small">La clé est bien enregistrée sur le serveur ; par sécurité, elle n'est jamais réaffichée (le champ reste vide).</p>` : ''}
        <p class="muted">La clé se trouve dans l'application iopool (Réglages, en bas). Elle reste sur le serveur et n'est jamais réaffichée. Import automatique toutes les heures si le déclencheur <code>hourlyIopool</code> est installé.</p>
        <form data-on="submit:iokey" class="row">
          <input id="io-key" class="grow" type="password" autocomplete="off" aria-label="Clé API iopool" placeholder="${io.has_key ? 'Nouvelle clé (facultatif)' : 'Clé API iopool'}" maxlength="200">
          <button type="submit" class="secondary">Enregistrer la clé</button></form>
        <div id="io-list"></div>
        <div class="row">
          ${io.has_key ? html`<button type="button" class="secondary" data-on="click:iolist">Choisir le bassin</button>` : ''}
          ${io.linked ? html`<button type="button" class="secondary" data-on="click:iosync">Importer maintenant</button><button type="button" class="secondary" data-on="click:iounlink">Dissocier</button>` : ''}
          ${io.has_key ? html`<button type="button" class="secondary" data-on="click:iodel">Supprimer la clé</button>` : ''}
        </div></section>` : ''}
      ${ctx.admin && show('data') ? importCard() : ''}
      ${ctx.admin && show('data') ? html`<section class="card"><h2>${badge('download')} Exporter les données</h2>
        <p class="muted">Trois fichiers CSV (mesures, traitements, entretien) pour l'année choisie, lisibles dans Excel ou Google Sheets.</p>
        <div class="row"><select id="exp-year" aria-label="Année à exporter"><option value="">Chargement…</option></select>
          <button type="button" class="secondary" data-on="click:export">Exporter</button></div></section>` : ''}
      ${show('general') ? html`<section class="card"><h2>${badge('camera')} Photo de la piscine</h2>
        ${pool.photo_id ? html`<img class="photo" alt="Photo de la piscine" data-attachment="${pool.photo_id}">` : html`<p class="muted">Pas encore de photo.</p>`}
        ${ctx.admin ? photoPicker('pool') : ''}
      </section>
      ` : ''}
      ${ctx.admin && show('data') ? html`<section class="card danger-zone"><h2>${badge('trash')} Supprimer la piscine</h2>
        <p class="muted">La piscine disparaît pour tous ses membres. Ses relevés et ses photos restent archivés dans le Drive du propriétaire de l'application.</p>
        <form data-on="submit:del">
          <label for="confirm-name">Pour confirmer, saisissez son nom : <strong>${pool.name}</strong></label>
          <input id="confirm-name" name="confirmName" autocomplete="off" required>
          <button type="submit" class="danger">Supprimer définitivement</button>
        </form></section>` : ''}`);
    function drawChecklist() {
      const box = root.querySelector('#season-list');
      if (!box) return;
      const to = root.querySelector('#season-to').value;
      mount(box, html`<legend>Liste de contrôle (cochez ce qui est fait)</legend>${(CHECKLISTS[to] || []).map((item, i) => html`<label for="ck-${i}"><input type="checkbox" id="ck-${i}" value="${item}"> ${item}</label>`)}`);
    }
    drawChecklist();
    if (ctx.admin && show('data')) {
      bindImport(root, ctx);
      ctx.app.api.call('poolYears', { poolId: ctx.poolId }).then((years) => {
        const sel = root.querySelector('#exp-year');
        if (!sel) return;
        mount(sel, years.length ? html`${[...years].reverse().map((y) => html`<option value="${y}">${y}</option>`)}` : html`<option value="">Aucune donnée</option>`);
      }, () => {});
    }
    function showIopool(list) {
      const box = root.querySelector('#io-list');
      mount(box, list.length ? html`<p>Bassins iopool de ce compte :</p><ul class="plain">${list.map((x) => html`<li><button type="button" class="small secondary" data-on="click:iopick" data-id="${x.id}">${x.title}${x.latest && x.latest.temp !== null ? ` · ${String(x.latest.temp).replace('.', ',')} °C` : ''}${x.mode ? ` · ${x.mode}` : ''}</button></li>`)}</ul>`
        : html`<p class="muted">Aucun bassin sur ce compte iopool.</p>`);
      bind(box, { async iopick(e, n) {
        try { await ctx.app.api.call('linkIopool', { poolId: ctx.poolId, id: n.dataset.id }); ctx.reload(); } catch (x) { fail(ctx)(x); }
      } });
    }
    const saveLoc = async (location) => {
      try { await ctx.app.api.call('updatePool', { poolId: ctx.poolId, location }); ctx.reload(); } catch (x) { fail(ctx)(x); }
    };
    let found = [];
    bind(root, {
      async find() {
        const q = root.querySelector('#loc-q').value.trim();
        if (q.length < 2) return showError(ctx.el, 'Saisissez au moins deux lettres');
        try { found = await geocode(q); } catch (x) { return fail(ctx)(x); }
        mount(root.querySelector('#loc-res'), found.length
          ? html`<ul class="plain">${found.map((r, i) => html`<li><button type="button" class="small secondary" data-on="click:pick" data-i="${i}">${r.label}</button></li>`)}</ul>`
          : html`<p class="muted">Aucune commune trouvée.</p>`);
        bind(root.querySelector('#loc-res'), { pick: (e, n) => saveLoc({ address: found[Number(n.dataset.i)].label, latitude: found[Number(n.dataset.i)].latitude, longitude: found[Number(n.dataset.i)].longitude }) });
      },
      gps() {
        if (!navigator.geolocation) return showError(ctx.el, 'Position indisponible sur cet appareil');
        navigator.geolocation.getCurrentPosition(
          (pos) => saveLoc({ address: '', latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
          () => showError(ctx.el, 'Position refusée ou indisponible'), { timeout: 15000 });
      },
      clearloc: () => saveLoc(null),
      async filt() {
        const offpeak = [0, 1].map((i) => ({ from: root.querySelector(`#op-from-${i}`).value, to: root.querySelector(`#op-to-${i}`).value }))
          .filter((w) => w.from || w.to);
        if (offpeak.some((w) => !w.from || !w.to)) return showError(ctx.el, 'Indiquez le début et la fin de chaque plage');
        const min = parseNum(root.querySelector('#fmin').value);
        if (!Number.isFinite(min)) return showError(ctx.el, 'Durée minimale : nombre attendu');
        const pw = root.querySelector('#pump-w').value.trim(), kw = root.querySelector('#kwh').value.trim();
        if (pw && !Number.isFinite(parseNum(pw))) return showError(ctx.el, 'Puissance : nombre attendu');
        if (kw && !Number.isFinite(parseNum(kw))) return showError(ctx.el, 'Prix du kWh : nombre attendu');
        try { await ctx.app.api.call('updatePool', { poolId: ctx.poolId, offpeak, filtration_min_hours: min, pump_power_w: pw ? parseNum(pw) : '', kwh_price: kw ? parseNum(kw) : '' }); ctx.reload(); } catch (x) { fail(ctx)(x); }
      },
      seasonto: drawChecklist,
      async export() {
        const year = Number(root.querySelector('#exp-year').value);
        if (!year) return showError(ctx.el, 'Aucune donnée à exporter');
        try {
          const e = await ctx.app.api.call('exportPoolYear', { poolId: ctx.poolId, year });
          const base = `${safeName(pool.name)}-${year}`;
          downloadCsv(`mesures-${base}.csv`, measurementsCsv(e.measurements));
          downloadCsv(`traitements-${base}.csv`, treatmentsCsv(e.treatments));
          downloadCsv(`entretien-${base}.csv`, maintenanceCsv(e.maintenance));
        } catch (x) { fail(ctx)(x); }
      },
      async season() {
        const to = root.querySelector('#season-to').value;
        const day = root.querySelector('#season-date').value;
        const done = [...root.querySelectorAll('#season-list input:checked')].map((i) => i.value);
        const note = root.querySelector('#season-note').value.trim();
        const season_note = [done.length ? `Fait : ${done.join(', ')}` : '', note].filter(Boolean).join('. ').slice(0, 400);
        const season_date = day && day !== todayIso ? new Date(`${day}T12:00:00`).toISOString() : undefined;
        try { await ctx.app.api.call('updatePool', { poolId: ctx.poolId, season_state: to, season_date, season_note }); await ctx.app.boot(ctx.poolId, false); ctx.reload(); } catch (x) { fail(ctx)(x); }
      },
      guide() { ctx.app.go('restart', { poolId: ctx.poolId }); },
      async restart() {
        const th = parseNum(root.querySelector('#rs-th').value), days = parseNum(root.querySelector('#rs-days').value);
        if (!Number.isFinite(th) || !Number.isFinite(days)) return showError(ctx.el, 'Nombre attendu');
        try { await ctx.app.api.call('updatePool', { poolId: ctx.poolId, restart_threshold: th, restart_alert_days: days }); ctx.reload(); } catch (x) { fail(ctx)(x); }
      },
      async iokey() {
        const key = root.querySelector('#io-key').value.trim();
        if (!key) return showError(ctx.el, 'Saisissez la clé iopool');
        try {
          const r = await ctx.app.api.call('setIopoolKey', { poolId: ctx.poolId, key });
          root.querySelector('#io-key').value = '';
          // Un seul bassin sur le compte iopool : il est associé tout de suite.
          if (r.pools.length === 1) { await ctx.app.api.call('linkIopool', { poolId: ctx.poolId, id: r.pools[0].id }); return ctx.reload(); }
          showIopool(r.pools);
          if (r.pools.length) root.querySelector('#io-list').insertAdjacentHTML('afterbegin', '<p class="notice" role="status">Clé enregistrée. Touchez votre bassin pour l\'associer.</p>');
        } catch (x) { fail(ctx)(x); }
      },
      async iolist() {
        try { showIopool((await ctx.app.api.call('listIopoolPools', { poolId: ctx.poolId })).pools); } catch (x) { fail(ctx)(x); }
      },
      async iosync() {
        try { const r = await ctx.app.api.call('iopoolSync', { poolId: ctx.poolId }); if (!r.imported) showError(ctx.el, 'Pas de nouvelle mesure iopool.'); ctx.reload(); } catch (x) { fail(ctx)(x); }
      },
      async iounlink() {
        try { await ctx.app.api.call('linkIopool', { poolId: ctx.poolId, id: null }); ctx.reload(); } catch (x) { fail(ctx)(x); }
      },
      async iodel() {
        if (!confirm('Supprimer la clé iopool ? Les mesures déjà importées sont conservées.')) return;
        try { await ctx.app.api.call('setIopoolKey', { poolId: ctx.poolId, key: null }); ctx.reload(); } catch (x) { fail(ctx)(x); }
      },
      async del(e) {
        const confirmName = formData(e.target).confirmName;
        if (confirmName.trim() !== String(pool.name).trim()) return showError(ctx.el, 'Le nom saisi ne correspond pas');
        try {
          await ctx.app.api.call('deletePool', { poolId: ctx.poolId, confirmName });
          if (localStorage.getItem('pm.lastPool') === ctx.poolId) localStorage.removeItem('pm.lastPool');
          ctx.app.state.poolId = null;
          await ctx.app.boot(null, false);
          ctx.app.go('pools');
        } catch (x) { fail(ctx)(x); }
      },
      async save(e) {
        try { await ctx.app.api.call('updatePool', { poolId: ctx.poolId, name: formData(e.target).name.trim() }); await ctx.app.boot(ctx.poolId, false); ctx.reload(); } catch (x) { fail(ctx)(x); }
      },
    });
    bindPhotoPickers(root, async (name, img) => {
      const { id } = await ctx.app.api.call('uploadAttachment', { poolId: ctx.poolId, mime: img.mime, base64: img.base64, kind: 'pool_photo' });
      await ctx.app.api.call('setPoolPhoto', { poolId: ctx.poolId, id });
      ctx.reload();
    }, fail(ctx));
    loadImages(root, ctx.app, ctx.poolId);
  },

  async volume(root, ctx) {
    const { pool } = ctx.d;
    const state = { shape: pool.shape || 'rect_flat', dims: pool.dimensions || {}, manual: false };
    if (pool.shape) { const c = computeVolume(pool.shape, state.dims); state.manual = Number.isNaN(c) || Math.abs(c - Number(pool.volume_m3)) > 0.05; }
    const read = (key) => key.split('.').reduce((o, k) => (o ? o[k] : undefined), state.dims);
    const draw = () => {
      const spec = SHAPE_FIELDS[state.shape];
      const zones = state.dims.zones || [{}];
      const dis = ctx.admin ? '' : 'disabled';
      mount(root, html`<section class="card">
        <label for="shape">Forme</label>
        <select id="shape" data-on="change:shape" ${dis}>${Object.entries(SHAPE_FIELDS).map(([k, s]) => html`<option value="${k}" ${k === state.shape ? 'selected' : ''}>${s.label}</option>`)}</select>
        <p class="muted">Saisissez la <strong>hauteur d'eau</strong> (en général 10 à 15 cm sous la margelle), pas la hauteur du bassin.</p>
        ${spec.fields.map(([key, label]) => html`<label for="f-${key}">${label}</label>
          <input id="f-${key}" inputmode="decimal" data-key="${key}" data-on="input:field" value="${read(key) ?? ''}" ${dis}>`)}
        ${spec.zones ? html`${zones.map((z, i) => html`<fieldset class="zone"><legend>Zone ${i + 1}</legend>
            <label for="z${i}l">Longueur (m)</label><input id="z${i}l" inputmode="decimal" data-zone="${i}" data-key="length" data-on="input:zone" value="${z.length ?? ''}" ${dis}>
            <label for="z${i}s">Hauteur d'eau au début (m)</label><input id="z${i}s" inputmode="decimal" data-zone="${i}" data-key="depth_start" data-on="input:zone" value="${z.depth_start ?? ''}" ${dis}>
            <label for="z${i}e">Hauteur d'eau à la fin (m)</label><input id="z${i}e" inputmode="decimal" data-zone="${i}" data-key="depth_end" data-on="input:zone" value="${z.depth_end ?? ''}" ${dis}>
          </fieldset>`)}
          ${ctx.admin ? html`<button class="secondary" data-on="click:addZone">+ Ajouter une zone</button>` : ''}` : ''}
        <p class="big" id="computed"></p>
        <label class="check"><input type="checkbox" data-on="change:manual" ${state.manual ? 'checked' : ''} ${dis}> Saisir le volume à la main</label>
        <label for="vol">Volume (m³)</label><input id="vol" inputmode="decimal" value="${state.volume ?? String(pool.volume_m3).replace('.', ',')}" ${state.manual && ctx.admin ? '' : 'disabled'}>
        ${ctx.admin ? html`<button data-on="click:save">Enregistrer le volume</button>` : ''}
      </section>`);
      bind(root, handlers);
      refresh();
    };
    const refresh = () => {
      const v = computeVolume(state.shape, state.dims);
      root.querySelector('#computed').textContent = Number.isNaN(v) ? 'Volume calculé : complétez les cotes' : `Volume calculé : ${String(v).replace('.', ',')} m³`;
      if (!state.manual && !Number.isNaN(v)) root.querySelector('#vol').value = String(v).replace('.', ',');
      return v;
    };
    const setKey = (key, value) => {
      const parts = key.split('.');
      let o = state.dims;
      while (parts.length > 1) { const k = parts.shift(); o = o[k] ||= {}; }
      if (Number.isNaN(value)) delete o[parts[0]]; else o[parts[0]] = value;
    };
    const handlers = {
      shape: (e) => { state.shape = e.target.value; state.dims = {}; draw(); },
      field: (e, n) => { setKey(n.dataset.key, parseNum(n.value)); refresh(); },
      zone: (e, n) => {
        state.dims.zones ||= [{}];
        const z = state.dims.zones[Number(n.dataset.zone)] ||= {};
        const v = parseNum(n.value);
        if (Number.isNaN(v)) delete z[n.dataset.key]; else z[n.dataset.key] = v;
        refresh();
      },
      addZone: () => { state.dims.zones = [...(state.dims.zones || [{}]), {}]; draw(); },
      manual: (e) => { state.volume = root.querySelector('#vol').value; state.manual = e.target.checked; draw(); },
      async save() {
        const computed = refresh();
        const volume = state.manual ? parseNum(root.querySelector('#vol').value) : computed;
        if (Number.isNaN(volume)) return showError(ctx.el, 'Volume incomplet : complétez les cotes ou saisissez le volume');
        try {
          await ctx.app.api.call('updatePool', { poolId: ctx.poolId, shape: state.shape, dimensions: state.dims, volume_m3: volume });
          ctx.reload('volume');
        } catch (x) { fail(ctx)(x); }
      },
    };
    draw();
  },

  async equipment(root, ctx) {
    const { equipment, products } = ctx.d;
    const dis = ctx.admin ? '' : 'disabled';
    const productOptions = (cur, cats) => html`<option value="">—</option>${products.filter((p) => !cats || cats.includes(p.category))
      .map((p) => html`<option value="${p.id}" ${p.id === cur ? 'selected' : ''}>${p.name}${p.brand ? ' – ' + p.brand : ''}</option>`)}`;
    const detailFields = (kind, det) => {
      const num = (key, label) => html`<label for="${kind}-${key}">${label}</label><input id="${kind}-${key}" inputmode="decimal" data-det="${key}" value="${det[key] ?? ''}" ${dis}>`;
      if (kind === 'robot') return html`<label for="robot-model">Modèle</label><input id="robot-model" data-det="model" data-text="1" value="${det.model ?? ''}" ${dis}>
        ${num('cycle_min', 'Durée d\'un cycle (min)')}
        <p>Jours prévus</p><div class="row">${DAYS.map((d, i) => html`<label class="check"><input type="checkbox" data-day="${i + 1}" ${(det.days || []).includes(i + 1) ? 'checked' : ''} ${dis}>${d}</label>`)}</div>`;
      if (kind === 'heat_pump') return html`${num('power_kw', 'Puissance (kW)')}${num('setpoint_c', 'Consigne (°C)')}`;
      if (kind === 'cover') return html`<label for="cover-model">Modèle</label><input id="cover-model" data-det="model" data-text="1" maxlength="60" value="${det.model ?? ''}" placeholder="ex. GeoBubble EnergyGuard 500 µm" ${dis}>
        <label for="cover-color">Couleur</label><input id="cover-color" data-det="color" data-text="1" maxlength="30" value="${det.color ?? ''}" placeholder="noire, bleue, transparente…" ${dis}>
        ${num('thickness_um', 'Épaisseur (microns)')}${num('heat_gain_c', 'Gain de température annoncé (°C)')}${num('evaporation_pct', 'Réduction de l\'évaporation (%)')}
        <p class="muted small">Une bâche opaque (noire) bloque la lumière : PoolMgmt en tient compte dans le risque d'algues et la température prévue. Notez « Pose / Retrait de la bâche » depuis l'accueil.</p>`;
      if (kind === 'shelter') return html`<label for="shelter-model">Modèle</label><input id="shelter-model" data-det="model" data-text="1" maxlength="60" value="${det.model ?? ''}" ${dis}>
        <p class="muted small">Abri fermé = effet de serre (eau plus chaude, chlore protégé du soleil). Notez « Ouverture / Fermeture de l'abri » depuis l'accueil.</p>`;
      if (kind === 'ph_regulation') return html`<label for="ph-prod">Produit du bidon</label><select id="ph-prod" data-det="product_id" data-text="1" ${dis}>${productOptions(det.product_id, ['ph_minus', 'ph_plus'])}</select>${num('container_l', 'Contenance du bidon (L)')}`;
      if (kind === 'treatment') return html`<label for="tr-prod">Produit</label><select id="tr-prod" data-det="product_id" data-text="1" ${dis}>${productOptions(det.product_id)}</select>${num('container_l', 'Contenance du bidon (L), si dosage automatique')}`;
      return '';
    };
    mount(root, html`${Object.entries(EQUIPMENT_LABELS).map(([kind, [label, subs]]) => {
      const cur = equipment[kind];
      const det = cur?.details || {};
      return html`<section class="card" data-kind="${kind}">
        <label for="eq-${kind}" class="eq-label">${badge(EQUIPMENT_ICON[kind] || 'wrench')} ${label}</label>
        <select id="eq-${kind}" data-sub="1" ${dis}>${Object.entries(subs).map(([k, l]) => html`<option value="${k}" ${cur?.subtype === k ? 'selected' : ''}>${l}</option>`)}</select>
        ${cur ? '' : html`<p class="muted">Non renseigné.</p>`}
        <div class="det">${cur && cur.subtype !== 'none' ? detailFields(kind, det) : ''}</div>
        <label for="${kind}-notes">Remarque</label><input id="${kind}-notes" maxlength="200" data-det="notes" data-text="1" value="${det.notes ?? ''}" ${dis}>
        ${cur?.photo_id ? html`<img class="photo" alt="Photo ${label}" data-attachment="${cur.photo_id}">` : ''}
        ${cur ? html`<p class="muted">Depuis le ${String(cur.valid_from).slice(0, 10)}</p>` : ''}
        <div class="row">
          ${ctx.admin ? html`<button aria-label="Enregistrer ${label}" data-on="click:save" data-kind="${kind}">Enregistrer</button>` : ''}
          <button class="secondary" data-on="click:history" data-kind="${kind}">Historique</button>
        </div>
        ${ctx.admin && ctx.d.ai_enabled && LOOKUP_KINDS.includes(kind) && cur && cur.subtype !== 'none' ? html`<div class="row">
          <input class="grow" aria-label="Référence ${label}" data-q="${kind}" maxlength="100" placeholder="Marque et modèle">
          <button class="small secondary" data-on="click:lookup" data-kind="${kind}">🤖 Remplir avec l'IA</button></div><div class="ai-src"></div>` : ''}
        ${ctx.admin && cur ? photoPicker(kind) : ''}
        <div class="history"></div>
      </section>`;
    })}`);
    const collect = (card) => {
      const details = {};
      card.querySelectorAll('[data-det]').forEach((n) => {
        const v = n.dataset.text ? n.value.trim() : parseNum(n.value);
        if (v !== '' && !(typeof v === 'number' && Number.isNaN(v))) details[n.dataset.det] = v;
      });
      const days = [...card.querySelectorAll('[data-day]')].filter((n) => n.checked).map((n) => Number(n.dataset.day));
      if (days.length) details.days = days;
      return { subtype: card.querySelector('[data-sub]').value, details };
    };
    root.querySelectorAll('select[data-sub]').forEach((sel) => sel.addEventListener('change', () => {
      const card = sel.closest('section[data-kind]');
      const kind = card.dataset.kind;
      const cur = equipment[kind];
      mount(card.querySelector('.det'), html`${sel.value === 'none' ? '' : detailFields(kind, cur && cur.subtype === sel.value ? cur.details || {} : {})}`);
    }));
    bind(root, {
      async save(e, n) {
        const card = n.closest('section[data-kind]');
        const kind = n.dataset.kind;
        const prev = equipment[kind];
        const next = collect(card);
        try {
          await ctx.app.api.call('setEquipment', { poolId: ctx.poolId, kind, ...next, photo_id: prev && prev.subtype === next.subtype ? prev.photo_id : '' });
          ctx.reload('equipment');
        } catch (x) { fail(ctx)(x); }
      },
      async lookup(e, n) {
        const card = n.closest('section[data-kind]');
        const kind = n.dataset.kind;
        const q = card.querySelector('[data-q]').value.trim();
        const src = card.querySelector('.ai-src');
        if (q.length < 2) return showError(ctx.el, 'Saisissez la marque et le modèle');
        mount(src, html`<p class="skeleton">Recherche en cours…</p>`);
        try {
          const r = await ctx.app.api.call('aiLookup', { poolId: ctx.poolId, kind, query: q });
          Object.entries(r.fields).forEach(([k, v]) => {
            const input = card.querySelector(`[data-det="${k}"]`);
            if (input && v !== null && v !== '' && input.tagName !== 'SELECT') { input.value = typeof v === 'number' ? String(v).replace('.', ',') : v; input.classList.add('ai-filled'); }
          });
          mount(src, sourcesBlock(r));
        } catch (x) { mount(src, html``); fail(ctx)(x); }
      },
      async history(e, n) {
        const box = n.closest('section[data-kind]').querySelector('.history');
        const [, subs] = EQUIPMENT_LABELS[n.dataset.kind];
        try {
          const rows = await ctx.app.api.call('listEquipmentHistory', { poolId: ctx.poolId, kind: n.dataset.kind });
          mount(box, html`<ul>${rows.map((r) => html`<li>${String(r.valid_from).slice(0, 10)} → ${r.valid_to ? String(r.valid_to).slice(0, 10) : 'aujourd\'hui'} : ${subs[r.subtype] || r.subtype}</li>`)}</ul>`);
        } catch (x) { fail(ctx)(x); }
      },
    });
    bindPhotoPickers(root, async (kind, img) => {
      const { id } = await ctx.app.api.call('uploadAttachment', { poolId: ctx.poolId, mime: img.mime, base64: img.base64, kind: 'equipment_photo', linked_table: 'equipment', linked_id: kind });
      const cur = equipment[kind];
      await ctx.app.api.call('setEquipment', { poolId: ctx.poolId, kind, subtype: cur.subtype, details: cur.details, photo_id: id });
      ctx.reload('equipment');
    }, fail(ctx));
    loadImages(root, ctx.app, ctx.poolId);
  },

  async products(root, ctx) {
    const { products } = ctx.d;
    const aiBox = () => (ctx.admin && ctx.d.ai_enabled ? html`<form class="card" data-on="submit:lookup">
      <h2>${badge('sparkle')} Remplir une fiche avec l'IA</h2>
      <label for="p-q">Nom commercial ou référence</label>
      <input id="p-q" maxlength="100" placeholder="ex. Bayrol Chlorilong Summer" required>
      <p class="muted small">L'IA cherche la fiche sur internet et pré-remplit le formulaire ci-dessous. Vérifiez avant d'enregistrer.</p>
      <button type="submit" class="secondary">🤖 Chercher</button><div id="p-src"></div></form>` : '');
    const form = (p = {}) => html`<form data-on="submit:save" class="card">
      <h2>${p.id ? 'Modifier le produit' : 'Ajouter un produit'}</h2>
      <input type="hidden" name="id" value="${p.id || ''}">
      <label for="p-name">Nom</label><input id="p-name" name="name" maxlength="80" required value="${p.name || ''}">
      <label for="p-brand">Marque</label><input id="p-brand" name="brand" maxlength="60" value="${p.brand || ''}">
      <label for="p-cat">Catégorie</label><select id="p-cat" name="category">${Object.entries(CATEGORY_LABELS).map(([k, l]) => html`<option value="${k}" ${k === (p.category || 'other') ? 'selected' : ''}>${l}</option>`)}</select>
      <label for="p-form">Forme</label><select id="p-form" name="form">${Object.entries(FORM_LABELS).map(([k, l]) => html`<option value="${k}" ${k === (p.form || 'liquid') ? 'selected' : ''}>${l}</option>`)}</select>
      <label for="p-ai">Principe actif</label><input id="p-ai" name="active_ingredient" maxlength="80" value="${p.active_ingredient || ''}">
      <label for="p-conc">Concentration</label><input id="p-conc" name="concentration" maxlength="40" value="${p.concentration || ''}" placeholder="ex. 15 %">
      <label for="p-dose">Dose de référence (notice)</label><input id="p-dose" name="ref_dose" maxlength="200" value="${p.ref_dose || ''}" placeholder="ex. 100 mL pour 10 m³ → −0,1 pH">
      <label for="p-notes">Remarques</label><textarea id="p-notes" name="notes" maxlength="500" rows="2">${p.notes || ''}</textarea>
      <fieldset><legend>Stock</legend>
        <div class="row"><label for="p-sq">Quantité en stock</label><input id="p-sq" name="stock_qty" inputmode="decimal" value="${p.stock_qty ?? ''}" style="width:7rem">
          <label for="p-su">Unité</label><select id="p-su" name="stock_unit"><option value="">—</option>${['L', 'mL', 'kg', 'g', 'galet', 'dose'].map((u) => html`<option value="${u}" ${p.stock_unit === u ? 'selected' : ''}>${u}</option>`)}</select></div>
        <label for="p-sa">Alerte quand le stock descend sous</label><input id="p-sa" name="stock_alert" inputmode="decimal" value="${p.stock_alert ?? ''}" style="width:7rem">
        <p class="muted small">Le stock baisse tout seul à chaque traitement noté avec ce produit (si l'unité est compatible).</p>
        <label for="p-price">${priceLabel(p.stock_unit)}</label><input id="p-price" name="price_ref" inputmode="decimal" value="${priceRef(p)}" style="width:7rem">
        <p class="muted small">Sert au bilan de consommation. Il est aussi mis à jour quand vous indiquez le prix payé en réapprovisionnant (onglet Stock).</p>
      </fieldset>
      <div class="row"><button type="submit">Enregistrer le produit</button>${p.id ? html`<button type="button" class="secondary" data-on="click:cancel">Annuler</button>` : ''}</div>
    </form>`;
    const draw = (editing) => {
      mount(root, html`<section class="card"><table><tbody>${products.map((p) => html`<tr>
        <td><strong>${p.name}</strong>${p.brand ? html`<br><small class="muted">${p.brand}</small>` : ''}</td>
        <td>${CATEGORY_LABELS[p.category] || p.category}</td>
        <td>${ctx.admin ? html`<button class="secondary" data-on="click:edit" data-id="${p.id}">Modifier</button>
          <button class="danger" data-on="click:del" data-id="${p.id}">Supprimer</button>` : ''}</td></tr>`)}</tbody></table></section>
        ${ctx.admin ? html`${editing ? '' : aiBox()}${form(editing)}` : ''}`);
      bind(root, handlers);
    };
    const handlers = {
      edit: (e, n) => { draw(products.find((p) => p.id === n.dataset.id)); root.querySelector('#p-name').focus(); },
      cancel: () => draw(),
      async lookup() {
        const q = root.querySelector('#p-q').value.trim();
        const src = root.querySelector('#p-src');
        mount(src, html`<p class="skeleton">Recherche en cours… (jusqu'à une minute)</p>`);
        try {
          const r = await ctx.app.api.call('aiLookup', { poolId: ctx.poolId, kind: 'product', query: q });
          const f = r.fields;
          const set = (id, v) => { const n = root.querySelector(id); if (n && v !== undefined && v !== null) { n.value = v; n.classList.add('ai-filled'); } };
          set('#p-name', f.name); set('#p-brand', f.brand); set('#p-cat', f.category); set('#p-form', f.form);
          set('#p-ai', f.active_ingredient); set('#p-conc', f.concentration); set('#p-dose', f.ref_dose); set('#p-notes', f.notes);
          mount(src, sourcesBlock(r));
        } catch (x) { mount(src, html``); fail(ctx)(x); }
      },
      async del(e, n) {
        if (!confirm('Supprimer ce produit du catalogue ?')) return;
        try { await ctx.app.api.call('deleteProduct', { poolId: ctx.poolId, id: n.dataset.id }); ctx.reload('products'); } catch (x) { fail(ctx)(x); }
      },
      async save(e) {
        const f = formData(e.target);
        const product = { ...f, id: f.id || undefined };
        // Stock inchangé dans le formulaire : ne pas l'envoyer (il a pu être décompté depuis par un traitement).
        const orig = f.id && (ctx.d.products || []).find((x) => x.id === f.id);
        if (orig && String(f.stock_qty ?? '').trim() === String(orig.stock_qty ?? '').trim()) delete product.stock_qty;
        if (orig && String(f.price_ref ?? '').trim() === priceRef(orig)) delete product.price_ref;
        else if (product.price_ref !== undefined) product.price_ref = String(product.price_ref).trim() === '' ? '' : parseNum(product.price_ref);
        if (Number.isNaN(product.price_ref)) return fail(ctx)({ message: 'Prix : nombre attendu' });
        try { await ctx.app.api.call('saveProduct', { poolId: ctx.poolId, product }); ctx.reload('products'); } catch (x) { fail(ctx)(x); }
      },
    };
    draw();
  },
};
