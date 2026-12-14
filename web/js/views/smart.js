// Cartes Météo, Conseils et Filtration de l'accueil d'une piscine (v0.5).
import { html, mount, bind } from '../dom.js';
import { getForecast, weatherLabel } from '../weather.js';
import { computeAdvice, continuousReason } from '../advice.js';
import { computeFiltration } from '../filtration.js';
import { frDay } from '../labels.js';

const n1 = (x) => (x === null || x === undefined ? '–' : String(Math.round(x)).replace('.', ','));
const today = () => new Date().toLocaleDateString('sv-SE');
const bathKey = (poolId) => `pm.bathing.${poolId}`;
const TITLES = ['Diagnostic', 'Causes probables', "Plan d'action (daté)", 'Points de vigilance'];

/** Réponse de l'IA : texte simple, titres reconnus, lignes « - », désaccords mis en avant. Tout est échappé. */
function expertBlock(r) {
  const lines = String(r.text).split('\n').map((l) => l.trim()).filter(Boolean);
  return html`<div class="expert">${lines.map((l) => {
    const t = l.replace(/^#+\s*|\*\*/g, '').replace(/\s*:$/, '');
    if (TITLES.includes(t)) return html`<h3>${t}</h3>`;
    if (/^Désaccord\s*:/i.test(t)) return html`<p class="warnbox">${t}</p>`;
    return html`<p>${t.replace(/^[-•*]\s*/, '• ')}</p>`;
  })}<p class="muted small">Analyse par ${r.provider} (${r.model}). Les conseils automatiques ci-dessus restent la référence de sécurité ; la notice des produits fait foi.</p></div>`;
}

/** Affiche les trois cartes dans root ; la météo arrive ensuite et met à jour conseils et filtration. */
export function smartCards(root, app, poolId, d, canWrite) {
  const pool = d.pool || {};
  const hasLoc = typeof pool.latitude === 'number' && typeof pool.longitude === 'number';
  const state = { days: null, wxError: '' };

  const draw = () => {
    const bathing = localStorage.getItem(bathKey(poolId)) === today();
    const advice = computeAdvice({ latest: d.latest, bands: d.bands, regime: d.regime, volume: pool.volume_m3, products: d.products,
      days: state.days, season: pool.season_state });
    const filt = computeFiltration({ waterTemp: d.latest?.temp?.value ?? null, days: state.days, season: pool.season_state,
      minHours: pool.filtration_min_hours ?? undefined, offpeak: pool.offpeak || [], bathing,
      continuous: continuousReason(advice), shelter: d.equipment?.shelter?.subtype });
    const doses = [];
    mount(root, html`
      <section class="card" id="wx"><h2>Météo</h2>
        ${!hasLoc ? html`<p class="muted">Localisation de la piscine non renseignée.${d.role === 'admin' ? html` <button class="small secondary" data-on="click:loc">La renseigner</button>` : ''}</p>`
          : state.wxError ? html`<p class="muted">${state.wxError}</p>`
          : !state.days ? html`<p class="skeleton">Chargement de la météo…</p>`
          : html`<p class="muted">${pool.address || 'Position enregistrée'}</p><div class="wx">${state.days.slice(0, 4).map((x, i) => {
            const [icon, label] = weatherLabel(x.code);
            return html`<div class="wx-day"><small>${i === 0 ? "Aujourd'hui" : frDay(x.date)}</small><span class="wx-icon" title="${label}" aria-label="${label}">${icon}</span>
              <span>${n1(x.tmax)}° <small class="muted">${n1(x.tmin)}°</small></span>
              ${x.rain ? html`<small>${String(x.rain).replace('.', ',')} mm</small>` : ''}</div>`;
          })}</div>`}
      </section>
      <section class="card"><h2>Conseils</h2>
        ${advice.length ? html`<ul class="advice">${advice.map((a) => {
          const di = a.dose ? doses.push(a.dose) - 1 : -1;
          return html`<li class="adv-${a.level}"><strong>${a.title}</strong><p>${a.text}</p>
            ${a.dose && a.dose.quantity ? html`<p class="dose">Dose indicative : <strong>${String(a.dose.quantity).replace('.', ',')} ${a.dose.unit}</strong>${a.dose.product_name ? ` de ${a.dose.product_name}` : ''} pour ${String(pool.volume_m3).replace('.', ',')} m³</p>` : ''}
            ${a.dose && canWrite ? html`<button class="small secondary" data-on="click:note" data-i="${di}">Noter ce traitement</button>` : ''}</li>`;
        })}</ul><p class="muted small">Doses indicatives pour un produit courant : la notice du produit fait foi. Ajoutez toujours les produits un par un, filtration en marche.</p>`
          : html`<p>✅ Rien à corriger d'après les dernières mesures.</p>`}
        ${d.ai_enabled && canWrite ? html`<div class="row"><button class="secondary" data-on="click:expert">🤖 Analyse approfondie (IA)</button></div>` : ''}
        <div id="expert">${state.expert ? expertBlock(state.expert) : ''}</div>
      </section>
      <section class="card"><h2>Filtration</h2>
        ${filt.hours === 0 ? html`<p>${filt.reasons[0]}</p>` : html`<p class="t-value">${String(filt.hours).replace('.', ',')} h / jour</p>
          <p>${filt.slots.map((s, i) => html`${i ? ' et ' : ''}<strong>${s.from} – ${s.to}</strong>`)}</p>
          <ul class="muted">${filt.reasons.map((r) => html`<li>${r}</li>`)}</ul>
          <label class="check"><input type="checkbox" data-on="change:bath" ${bathing ? 'checked' : ''}> Baignade intense aujourd'hui</label>
          ${(pool.offpeak || []).length ? '' : html`<p class="muted">Renseignez vos heures creuses (Paramètres → Général) pour filtrer quand l'électricité est moins chère.</p>`}`}
      </section>`);
    bind(root, {
      loc: () => app.go('settings', { poolId, tab: 'general' }),
      async expert() {
        const box = root.querySelector('#expert');
        mount(box, html`<p class="skeleton">L'IA analyse les 30 derniers jours… (jusqu'à une minute)</p>`);
        try {
          state.expert = await app.api.call('aiExpert', { poolId, days: state.days || [], advice: advice.map((a) => a.title) });
          mount(box, expertBlock(state.expert));
        } catch (x) { mount(box, html`<p class="error" role="alert">${x.message}</p>`); }
      },
      note: (e, n) => app.go('treatment', { poolId, prefill: doses[Number(n.dataset.i)] }),
      bath(e) {
        if (e.target.checked) localStorage.setItem(bathKey(poolId), today()); else localStorage.removeItem(bathKey(poolId));
        draw();
      },
    });
  };
  draw();
  if (hasLoc) {
    getForecast(pool.latitude, pool.longitude)
      .then((f) => { state.days = f.days; })
      .catch(() => { state.wxError = 'Météo indisponible pour le moment.'; })
      .finally(() => { if (root.isConnected) draw(); });
  }
}
