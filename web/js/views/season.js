// Carte « Remise en service » de l'accueil (v0.7) : estimation de la date où l'eau atteint le seuil.
import { html, mount, bind } from '../dom.js';
import { badge } from '../icons.js';
import { restartChart } from '../chart.js';
import { isWinter, frDateTime } from '../labels.js';

const SHELTER = { none: 'sans abri', low: 'abri bas', mid: 'abri mi-haut', high: 'abri haut' };
const COVER = { none: 'sans bâche', bubble: 'bâche à bulles', bubble_opaque: 'bâche à bulles opaque', shutter: 'volet', winter: "bâche d'hiver" };
const fr = (x) => String(x).replace('.', ',');
const longDay = (day) => new Date(day + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const shortDay = (day) => new Date(day + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });

export const showSeasonCard = (state) => isWinter(state) || state === 'restart';

function body(r, canWrite) {
  const th = fr(r.threshold);
  if (r.status === 'no_location') return html`<p class="muted">Renseignez la localisation de la piscine (Plus → Paramètres → Bassin) : l'estimation utilise la météo locale.</p>`;
  if (r.status === 'no_reading') return html`<p>Relevez la température de l'eau pour estimer la date où elle atteindra ${th} °C.</p>
    ${canWrite ? html`<button data-on="click:measure">+ Relevé de température</button>` : ''}`;
  const last = r.last ? html`<p class="muted">Dernier relevé : <strong>${fr(r.last.value)} °C</strong> le ${shortDay(r.last.day)}.</p>` : '';
  if (r.status === 'reached') return html`<p class="restart-date">✅ ${th} °C atteints</p>${last}<p>La remise en route peut commencer : suivez le guide jour par jour.</p>`;
  const cfg = r.config ? `${SHELTER[r.config.shelter] || r.config.shelter}, ${COVER[r.config.cover] || r.config.cover}` : '';
  const model = r.model && r.model.calibrated
    ? `Modèle recalé sur vos relevés (${r.model.n} écarts, erreur moyenne ${fr(r.model.rmse)} °C) ; ${cfg}.`
    : `Coefficients par défaut (${cfg}) : l'estimation s'affine dès trois relevés espacés de quelques jours.`;
  return html`${r.status === 'estimated'
      ? html`<p>L'eau devrait atteindre ${th} °C vers le</p><p class="restart-date">${longDay(r.date)}</p>
        <p class="muted">Fourchette : ± ${r.plus_minus} jours${r.early && r.late ? ` (du ${shortDay(r.early)} au ${shortDay(r.late)})` : ''}.</p>`
      : html`<p>Pas de ${th} °C prévus avant le <strong>${shortDay(r.after)}</strong>.</p>`}
    ${last}
    ${restartChart(r.readings || [], r.curve || [], r.threshold)}
    <p class="muted small">${model} Météo à 16 jours, puis ${r.normals === 'archive' ? 'moyennes des trois dernières années' : 'normales approchées (archive météo indisponible)'}.</p>
    ${canWrite ? html`<div class="row"><button class="secondary small" data-on="click:measure">+ Relevé de température</button></div>` : ''}`;
}

/** Affiche la carte dans root (déjà présent dans la page). */
export async function seasonCard(root, app, poolId, d, canWrite) {
  // Signature : nouvelle estimation si un relevé, le seuil, la localisation ou l'équipement change.
  const t = JSON.stringify([d.latest?.temp?.taken_at || '', d.pool?.restart_threshold, d.pool?.latitude, d.pool?.longitude,
    d.equipment?.shelter?.subtype, d.equipment?.cover?.subtype]);
  const key = `pm.restart.${poolId}`;
  const draw = (inner) => {
    const pr = d.pool?.restart_progress;
    mount(root, html`<section class="card"><h2>${badge('sun')} Remise en service</h2>${inner}
      <div class="row"><button class="${d.pool?.season_state === 'restart' || pr?.done?.length ? '' : 'secondary'} small" data-on="click:guide">${pr?.done?.length ? `Guide de remise en service (${pr.done.length} étape(s) faite(s))` : 'Guide de remise en service'}</button></div>
      ${d.pool?.restart_alert_days ? html`<p class="muted small">Alerte par e-mail ${d.pool.restart_alert_days} jours avant la date estimée (réglable dans Paramètres).</p>` : ''}</section>`);
    bind(root, { measure: () => app.go('measure', { poolId }), guide: () => app.go('restart', { poolId }) });
  };
  try {
    const hit = JSON.parse(sessionStorage.getItem(key) || 'null');
    if (hit && hit.t === t && Date.now() - hit.at < 3600000 && hit.state === d.pool?.season_state) return draw(body(hit.r, canWrite));
  } catch { /* cache illisible */ }
  draw(html`<p class="skeleton">Calcul de l'estimation…</p>`);
  try {
    const r = await app.api.call('restartEstimate', { poolId });
    sessionStorage.setItem(key, JSON.stringify({ t, at: Date.now(), state: d.pool?.season_state, r }));
    draw(body(r, canWrite));
  } catch (x) {
    draw(html`<p class="muted">${x.message}</p>`);
  }
}

/** Ligne « sonde iopool » sous les dernières valeurs. */
export function iopoolLine(io, canWrite) {
  if (!io || !io.linked) return '';
  return html`<div class="iopool"><p class="muted small">Sonde iopool « ${io.title} » : ${io.last_at ? `dernière mesure ${frDateTime(io.last_at)}` : 'pas encore de mesure'}${io.mode === 'WINTER' ? ' (sonde en hivernage)' : ''}.
    ${canWrite ? html`<button class="small secondary" data-on="click:iosync">Importer maintenant</button>` : ''}</p>
    ${io.action_required ? html`<p class="warnbox" role="status"><strong>iopool signale une action à faire.</strong> Ouvrez l'application iopool pour le détail ; les conseils de PoolMgmt donnent les doses.</p>` : ''}
    ${io.status && io.status !== 'ok' ? html`<p class="warnbox">iopool : ${io.status}</p>`
      : io.stale ? html`<p class="warnbox">iopool : aucune nouvelle mesure depuis plus de 3 jours (sonde hors réseau ou à recharger ?).</p>` : ''}</div>`;
}
