// « Alertes et notifications » (Plus) : chaque personne choisit ses alertes, leurs moyens (e-mail, téléphone via ntfy)
// et leur moment (tout de suite ou résumé du matin), la plage de silence, les piscines suivies et le rappel d'agenda.
import { html, mount, bind, showError } from '../dom.js';
import { badge } from '../icons.js';
import { pushState, enablePush, disablePush, isIos, deviceToken } from '../push.js';

export const ALERTS = [
  ['task', 'Tâches', 'Tâche à faire aujourd\'hui ou en retard (tâches marquées « Alerter » dans Piscine → Tâches).'],
  ['value', 'Valeur hors plage', 'Après un relevé (le vôtre, celui d\'un autre membre ou d\'iopool).'],
  ['no_measure', 'Pas de relevé', 'Aucune mesure depuis plusieurs jours (hors hivernage).'],
  ['iopool', 'Sonde iopool', 'Action demandée par iopool ; sonde muette ou en erreur (admins).'],
  ['stock', 'Stock bas', 'Un produit passe sous son seuil d\'alerte.'],
  ['algae', 'Risque d\'algues', 'Estimé avec la désinfection, les phosphates, la chaleur et la météo.'],
  ['weather', 'Météo', 'Orage annoncé, ou chaleur au-dessus du seuil choisi (2 jours à l\'avance).'],
  ['restart', 'Remise en service', 'Date estimée qui approche, puis température atteinte.'],
  ['owner', 'Administration', 'Demandes d\'accès et quota IA atteint (propriétaire).'],
];
const HOURS = Array.from({ length: 24 }, (_, h) => h);
const hh = (h) => `${String(h).padStart(2, '0')} h`;

export async function notifsView(el, app, { poolId } = {}) {
  mount(el, html`<p class="skeleton">Chargement des réglages…</p>`);
  let s;
  let devices = [];
  let pst = 'unsupported';
  const listDevices = async () => app.api.call('listPushDevices', { token: await deviceToken() });
  try {
    [s, devices, pst] = await Promise.all([app.api.call('getNotifSettings'), listDevices().catch(() => []), pushState()]);
  } catch (x) { return showError(el, x.message); }
  let prefs = JSON.parse(JSON.stringify(s.prefs));
  const extra = (k, a) => {
    if (k === 'value') return html`<label>Dès <select aria-label="Valeur hors plage : niveau" data-on="change:param" data-k="value" data-f="level">
      <option value="red" ${a.level === 'red' ? 'selected' : ''}>le rouge</option><option value="orange" ${a.level === 'orange' ? 'selected' : ''}>l'orange</option></select></label>`;
    if (k === 'algae') return html`<label>Dès <select aria-label="Risque d'algues : niveau" data-on="change:param" data-k="algae" data-f="level">
      <option value="high" ${a.level === 'high' ? 'selected' : ''}>élevé</option><option value="medium" ${a.level === 'medium' ? 'selected' : ''}>moyen</option></select></label>`;
    if (k === 'no_measure') return html`<label>Après <input type="number" min="1" max="60" inputmode="numeric" aria-label="Pas de relevé : nombre de jours" value="${a.days}" data-on="change:param" data-k="no_measure" data-f="days"> jours</label>`;
    if (k === 'weather') return html`<label>Chaleur dès <input type="number" min="20" max="45" inputmode="numeric" aria-label="Météo : seuil de chaleur" value="${a.heat}" data-on="change:param" data-k="weather" data-f="heat"> °C</label>`;
    return '';
  };
  const draw = (msg) => {
    const rows = ALERTS.filter(([k]) => k !== 'owner' || s.is_owner);
    mount(el, html`<button class="back" data-on="click:back">‹ Réglages</button>
      <h1>Alertes et notifications</h1>
      <p class="muted">Vos réglages, rien que pour vous. « Tout de suite » : dans l'heure qui suit ; « Résumé » : un seul message le matin.</p>
      ${msg ? html`<p class="notice" role="status">${msg}</p>` : ''}
      <section class="card"><h2>${badge('bell')} Vos alertes</h2>
        <ul class="notif-list">${rows.map(([k, label, sub]) => {
          const a = prefs.alerts[k];
          return html`<li class="notif-row">
            <div class="grow"><strong>${label}</strong><br><small class="muted">${sub}</small></div>
            <div class="notif-ctl">
              <label class="check"><input type="checkbox" aria-label="${label} : e-mail" data-on="change:chan" data-k="${k}" data-c="email" ${a.email ? 'checked' : ''}> E-mail</label>
              <label class="check"><input type="checkbox" aria-label="${label} : téléphone" data-on="change:chan" data-k="${k}" data-c="push" ${a.push ? 'checked' : ''}> Téléphone</label>
              <select aria-label="${label} : quand" data-on="change:mode" data-k="${k}" ${!a.email && !a.push ? 'disabled' : ''}>
                <option value="now" ${a.mode === 'now' ? 'selected' : ''}>Tout de suite</option><option value="digest" ${a.mode === 'digest' ? 'selected' : ''}>Dans le résumé</option></select>
              ${extra(k, a)}
            </div></li>`;
        })}</ul>
      </section>
      <section class="card"><h2>${badge('clock')} Moments</h2>
        <label>Résumé du matin à <select aria-label="Heure du résumé" data-on="change:num" data-f="digest_hour">${HOURS.map((h) => html`<option value="${h}" ${prefs.digest_hour === h ? 'selected' : ''}>${hh(h)}</option>`)}</select></label>
        <label class="check"><input type="checkbox" aria-label="Plage de silence" data-on="change:quiet" ${prefs.quiet_from !== null ? 'checked' : ''}> Silence la nuit</label>
        ${prefs.quiet_from !== null ? html`<div class="row"><label>de <select aria-label="Silence : début" data-on="change:num" data-f="quiet_from">${HOURS.map((h) => html`<option value="${h}" ${prefs.quiet_from === h ? 'selected' : ''}>${hh(h)}</option>`)}</select></label>
          <label>à <select aria-label="Silence : fin" data-on="change:num" data-f="quiet_to">${HOURS.map((h) => html`<option value="${h}" ${prefs.quiet_to === h ? 'selected' : ''}>${hh(h)}</option>`)}</select></label></div>
          <p class="muted small">Pendant le silence, les alertes « tout de suite » attendent la fin de la plage.</p>` : ''}
        <label>Une même alerte ne revient pas avant <select aria-label="Délai avant de répéter une alerte" data-on="change:num" data-f="cooldown_h">${[6, 12, 24, 48, 72, 168].map((h) => html`<option value="${h}" ${prefs.cooldown_h === h ? 'selected' : ''}>${h < 48 ? `${h} h` : `${h / 24} jours`}</option>`)}</select></label>
      </section>
      ${s.pools.length > 1 ? html`<section class="card"><h2>${badge('pools')} Piscines suivies</h2>
        ${s.pools.map((p) => html`<label class="check"><input type="checkbox" aria-label="Alertes pour ${p.name}" data-on="change:pool" data-id="${p.id}" ${prefs.muted_pools.includes(p.id) ? '' : 'checked'}> ${p.name}${p.role === 'reader' ? ' (lecture seule : pas d\'alerte)' : ''}</label>`)}
      </section>` : s.pools.length === 1 ? html`<section class="card"><label class="check"><input type="checkbox" aria-label="Alertes pour ${s.pools[0].name}" data-on="change:pool" data-id="${s.pools[0].id}" ${prefs.muted_pools.includes(s.pools[0].id) ? '' : 'checked'}> Recevoir les alertes de ${s.pools[0].name}</label></section>` : ''}
      <div class="row"><button type="button" data-on="click:save">Enregistrer</button></div>
      <section class="card"><h2>${badge('phone')} Notifications sur le téléphone</h2>
        <label>Passer par <select aria-label="Notifications sur le téléphone : passer par" data-on="change:via">
          <option value="app" ${prefs.push_via === 'app' ? 'selected' : ''}>l'application PoolMgmt</option>
          <option value="ntfy" ${prefs.push_via === 'ntfy' ? 'selected' : ''}>l'application ntfy</option>
          <option value="both" ${prefs.push_via === 'both' ? 'selected' : ''}>les deux</option></select></label>
        <button type="button" class="secondary small" data-on="click:save">Enregistrer</button>
      </section>
      <section class="card"><h2>${badge('phone')} Application PoolMgmt sur cet appareil</h2>
        ${pst === 'on' ? html`<p>✓ Notifications activées sur cet appareil.</p>`
          : pst === 'install' ? html`<p>Sur iPhone, les notifications demandent l'application installée : Safari → <strong>Partager</strong> → <strong>Sur l'écran d'accueil</strong>, puis ouvrez PoolMgmt depuis son icône et revenez ici (iOS 16.4 ou plus).</p>`
          : pst === 'denied' ? html`<p class="warnbox">Notifications refusées pour PoolMgmt. Autorisez-les dans ${isIos() ? 'Réglages → Notifications → PoolMgmt' : 'les réglages du navigateur'}, puis revenez ici.</p>`
          : pst === 'unsupported' ? html`<p class="muted">Ce navigateur ne gère pas les notifications d'application. Utilisez ntfy.</p>`
          : html`<p>Recevez les alertes comme celles d'une vraie application, avec une pastille sur l'icône.</p>`}
        <div class="row">
          ${pst === 'off' || pst === 'on' ? html`<button type="button" data-on="click:enable">${pst === 'on' ? 'Réactiver sur cet appareil' : 'Activer sur cet appareil'}</button>` : ''}
          ${devices.length ? html`<button type="button" class="secondary" data-on="click:test" data-c="app">Envoyer un essai à mes appareils</button>` : ''}
        </div>
        ${devices.length ? html`<p class="small"><strong>Appareils activés</strong></p><ul class="small">${devices.map((d) => html`<li>${d.label}${d.this_device ? ' (cet appareil)' : ''} · depuis le ${new Date(d.created_at).toLocaleDateString('fr-FR')}
          <button type="button" class="ghost small" aria-label="Retirer ${d.label}" data-on="click:rmdev" data-id="${d.id}">Retirer</button></li>`)}</ul>` : ''}
      </section>
      <section class="card"><h2>${badge('phone')} Application ntfy</h2>
        <ol class="small">
          <li>Installez l'application gratuite <strong>ntfy</strong> (App Store ou Google Play).</li>
          <li>Dans ntfy, touchez <strong>+</strong> et abonnez-vous au sujet ci-dessous (serveur par défaut ntfy.sh).</li>
          <li>Cochez « Téléphone » sur les alertes voulues, enregistrez, puis envoyez un essai.</li>
        </ol>
        <p><code class="topic">${s.push_topic}</code> <button type="button" class="secondary small" data-on="click:copy">Copier</button></p>
        <p class="muted small">Ce sujet est secret : toute personne qui le connaît peut lire vos alertes (noms de piscine, valeurs, tâches). « Nouveau sujet » coupe l'ancien.</p>
        <div class="row"><button type="button" class="secondary" data-on="click:test" data-c="push">Envoyer un essai dans ntfy</button>
          <button type="button" class="ghost" data-on="click:renew">Nouveau sujet</button></div>
      </section>
      <section class="card"><h2>${badge('mail')} E-mail</h2>
        <p>Les e-mails partent à <strong>${s.email}</strong>.</p>
        <button type="button" class="secondary" data-on="click:test" data-c="email">Envoyer un e-mail d'essai</button>
      </section>
      <section class="card"><h2>${badge('calendar')} Agenda</h2>
        <label>Rappel le jour d'une tâche à <select aria-label="Rappel d'agenda" data-on="change:alarm">
          <option value="" ${prefs.calendar_alarm_hour === null ? 'selected' : ''}>Pas de rappel</option>
          ${HOURS.map((h) => html`<option value="${h}" ${prefs.calendar_alarm_hour === h ? 'selected' : ''}>${hh(h)}</option>`)}</select></label>
        <p class="muted small">Le lien d'agenda est dans Réglages → Affichage, agenda et aide. L'agenda de l'iPhone affiche ces rappels (désactivez « Supprimer les alertes » dans les réglages de l'abonnement) ; Google Agenda les ignore pour un agenda ajouté par lien.</p>
        <button type="button" class="secondary" data-on="click:save">Enregistrer</button>
      </section>`);
    bind(el, handlers);
  };
  const save = async (msg = 'Réglages enregistrés.') => {
    s = await app.api.call('saveNotifSettings', { prefs });
    prefs = JSON.parse(JSON.stringify(s.prefs));
    draw(msg);
  };
  const handlers = {
    back: () => app.go('more', { poolId }),
    chan: (e, n) => { prefs.alerts[n.dataset.k][n.dataset.c] = n.checked; draw(); el.querySelector(`[data-k="${n.dataset.k}"][data-c="${n.dataset.c}"]`)?.focus(); },
    mode: (e, n) => { prefs.alerts[n.dataset.k].mode = n.value; },
    param: (e, n) => { prefs.alerts[n.dataset.k][n.dataset.f] = n.type === 'number' ? Number(n.value) : n.value; },
    num: (e, n) => { prefs[n.dataset.f] = Number(n.value); },
    quiet: (e, n) => { if (n.checked) { prefs.quiet_from = 22; prefs.quiet_to = 7; } else { prefs.quiet_from = null; prefs.quiet_to = null; } draw(); },
    pool: (e, n) => { const id = n.dataset.id; prefs.muted_pools = n.checked ? prefs.muted_pools.filter((x) => x !== id) : [...prefs.muted_pools, id]; },
    via: (e, n) => { prefs.push_via = n.value; },
    enable: async () => {
      try {
        await enablePush(app.api);
        // Première activation : les alertes « Téléphone » passent par l'application, sauf choix contraire déjà fait.
        if (prefs.push_via === 'ntfy' && !devices.length) prefs.push_via = 'app';
        s = await app.api.call('saveNotifSettings', { prefs });
        prefs = JSON.parse(JSON.stringify(s.prefs));
        devices = await listDevices();
        pst = await pushState();
        draw('Notifications activées sur cet appareil. Cochez « Téléphone » sur les alertes voulues.');
      } catch (x) { showError(el, x.message); }
    },
    rmdev: async (e, n) => {
      try {
        const mine = devices.find((d) => d.id === n.dataset.id)?.this_device;
        await app.api.call('deletePushDevice', { id: n.dataset.id });
        // Cet appareil retiré (ou plus aucun) : on le désabonne aussi localement.
        if (mine) await disablePush();
        devices = await listDevices();
        if (!devices.length) await disablePush();
        pst = await pushState();
        draw('Appareil retiré.');
      } catch (x) { showError(el, x.message); }
    },
    alarm: (e, n) => { prefs.calendar_alarm_hour = n.value === '' ? null : Number(n.value); },
    save: () => save().catch((x) => showError(el, x.message)),
    test: async (e, n) => {
      try {
        await save('Réglages enregistrés.');
        await app.api.call('sendTestNotification', { channel: n.dataset.c });
        draw(n.dataset.c === 'push' ? 'Essai envoyé : il doit arriver dans ntfy d\'ici quelques secondes.' : n.dataset.c === 'app' ? 'Essai envoyé à vos appareils : il doit arriver d\'ici quelques secondes.' : `E-mail d'essai envoyé à ${s.email}.`);
      } catch (x) { showError(el, x.message); }
    },
    renew: async () => {
      if (!confirm('Créer un nouveau sujet ? Il faudra vous abonner au nouveau dans ntfy.')) return;
      try { s = await app.api.call('renewPushTopic'); prefs = JSON.parse(JSON.stringify(s.prefs)); draw('Nouveau sujet créé : abonnez-vous à lui dans ntfy.'); } catch (x) { showError(el, x.message); }
    },
    copy: async () => {
      try { await navigator.clipboard.writeText(s.push_topic); draw('Sujet copié.'); } catch { draw(`Sujet : ${s.push_topic}`); }
    },
  };
  draw();
}
