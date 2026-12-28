// Cartes Météo, Conseils et Filtration de l'accueil d'une piscine (v0.5).
import { html, mount, bind } from '../dom.js';
import { getForecast, weatherLabel } from '../weather.js';
import { computeAdvice, continuousReason } from '../advice.js';
import { computeFiltration } from '../filtration.js';
import { frDay } from '../labels.js';
import { icon, badge } from '../icons.js';
import { timelineSegments } from '../status.js';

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

const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}h`;

/** Frise de 24 h : plages de filtration sur fond d'heures creuses, trait rouge = maintenant. */
function filtrationTimeline(slots, offpeak) {
  const seg = timelineSegments(slots, offpeak);
  const pct = (m) => `${(m / 1440 * 100).toFixed(2)}%`;
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  return html`<div class="ftl" role="img" aria-label="Filtration ${slots.map((x) => `${x.from} à ${x.to}`).join(' et ')}">
      ${seg.cheap.map((x) => html`<span class="cheap" style="left:${pct(x.from)};width:${pct(x.to - x.from)}"></span>`)}
      ${seg.run.map((x) => html`<span class="run" style="left:${pct(x.from)};width:${pct(x.to - x.from)}"></span>`)}
      <span class="nowline" style="left:${pct(nowMin)}"></span>
    </div>
    <div class="ftl-axis">${[0, 360, 720, 1080, 1440].map((m) => html`<span>${hhmm(m)}</span>`)}</div>
    <div class="ftl-legend"><span><i class="r"></i>Filtration</span>${seg.cheap.length ? html`<span><i class="c"></i>Heures creuses</span>` : ''}</div>`;
}

const doseText = (a, pool) => html`<strong>${String(a.dose.quantity).replace('.', ',')} ${a.dose.unit}</strong>${a.dose.product_name ? ` de ${a.dose.product_name}` : ''} pour ${String(pool.volume_m3).replace('.', ',')} m³`;

/**
 * Remplit les emplacements de l'accueil : slots = {now, wx, advice, filt} (éléments du DOM).
 * La météo arrive ensuite et met à jour conseils et filtration.
 */
export function smartCards(slots, app, poolId, d, canWrite) {
  const pool = d.pool || {};
  const hasLoc = typeof pool.latitude === 'number' && typeof pool.longitude === 'number';
  const state = { days: null, wxError: '', effects: null };

  const draw = () => {
    if (!slots.advice.isConnected) return;
    const bathing = localStorage.getItem(bathKey(poolId)) === today();
    const advice = computeAdvice({ latest: d.latest, bands: d.bands, regime: d.regime, volume: pool.volume_m3, products: d.products,
      days: state.days, season: pool.season_state, effects: state.effects });
    const filt = computeFiltration({ waterTemp: d.latest?.temp?.value ?? null, days: state.days, season: pool.season_state,
      minHours: pool.filtration_min_hours ?? undefined, offpeak: pool.offpeak || [], bathing,
      continuous: continuousReason(advice), shelter: d.equipment?.shelter?.subtype });
    const doses = [];
    const top = advice.find((a) => a.level === 'red' || a.level === 'orange');
    const topDose = top?.dose ? doses.push(top.dose) - 1 : -1;
    mount(slots.now, top ? html`<section class="card now adv-${top.level}" aria-labelledby="now-h">
        <h2 id="now-h">${icon('alert', 20)} À faire maintenant</h2>
        <p class="now-title">${top.title}</p><p class="muted">${firstSentence(top.text)}</p>
        ${top.dose && top.dose.quantity ? html`<p class="now-dose">${doseText(top, pool)}</p>` : ''}
        ${top.dose && canWrite ? html`<button class="accent block" data-on="click:note" data-i="${topDose}">${icon('check', 20)} J'ai fait ce traitement</button>` : ''}
        <p class="small"><a href="#conseils">Détails${advice.length > 1 ? ` et ${advice.length - 1} autre(s) conseil(s)` : ''} plus bas</a></p>
      </section>` : html``);
    mount(slots.wx, html`<section class="card" id="meteo"><h2>${badge('sun')} Météo</h2>
        ${!hasLoc ? html`<p class="muted">Localisation de la piscine non renseignée.${d.role === 'admin' ? html` <button class="small secondary" data-on="click:loc">La renseigner</button>` : ''}</p>`
          : state.wxError ? html`<p class="muted">${state.wxError}</p>`
          : !state.days ? html`<p class="skeleton">Chargement de la météo…</p>`
          : html`<div class="wx">${state.days.slice(0, 4).map((x, i) => {
            const [ic, label] = weatherLabel(x.code);
            return html`<div class="wx-day"><small>${i === 0 ? "Aujourd'hui" : frDay(x.date)}</small><span class="wx-icon" title="${label}" aria-label="${label}">${ic}</span>
              <span><strong>${n1(x.tmax)}°</strong> <small class="muted">${n1(x.tmin)}°</small></span>
              ${x.rain ? html`<small>${String(x.rain).replace('.', ',')} mm</small>` : ''}</div>`;
          })}</div><p class="muted small">${pool.address || 'Position enregistrée'}</p>`}
      </section>`);
    mount(slots.advice, html`<section class="card" id="conseils"><h2>${badge('sparkle')} Conseils</h2>
        ${advice.length ? html`<ul class="advice">${advice.map((a) => {
          const di = a.dose ? doses.push(a.dose) - 1 : -1;
          return html`<li class="adv-${a.level}"><strong>${a.title}</strong><p>${a.text}</p>
            ${a.dose && a.dose.quantity ? html`<p class="dose">Dose indicative : ${doseText(a, pool)}</p>` : ''}
            ${a.dose && canWrite ? html`<button class="small secondary" data-on="click:note" data-i="${di}">Noter ce traitement</button>` : ''}</li>`;
        })}</ul><p class="muted small">Doses indicatives pour un produit courant : la notice du produit fait foi. Ajoutez toujours les produits un par un, filtration en marche.</p>`
          : html`<p>✅ Rien à corriger d'après les dernières mesures.</p>`}
        ${d.ai_enabled && canWrite ? html`<div class="row"><button class="secondary" data-on="click:expert">${icon('sparkle', 18)} Analyse approfondie (IA)</button></div>` : ''}
        <div id="expert">${state.expert ? expertBlock(state.expert) : ''}</div>
      </section>`);
    mount(slots.filt, html`<section class="card"><h2>${badge('filter')} Filtration</h2>
        ${filt.hours === 0 ? html`<p>${filt.reasons[0]}</p>` : html`<p><span class="hours">${String(filt.hours).replace('.', ',')} h</span> <span class="muted">par jour</span></p>
          <p>${filt.slots.map((x, i) => html`${i ? ' et ' : ''}<strong>${x.from} – ${x.to}</strong>`)}</p>
          ${filtrationTimeline(filt.slots, pool.offpeak || [])}
          ${typeof d.iopool?.filtration_hours === 'number' && d.iopool.linked ? html`<p class="muted small">iopool conseille <strong>${String(d.iopool.filtration_hours).replace('.', ',')} h</strong> par jour${Math.abs(d.iopool.filtration_hours - filt.hours) >= 2 ? ' : écart important, vérifiez la température de l\'eau et l\'état de la sonde.' : '.'}</p>` : ''}
          <details><summary>Pourquoi cette durée ?</summary><ul class="muted">${filt.reasons.map((r) => html`<li>${r}</li>`)}</ul></details>
          <label class="check"><input type="checkbox" data-on="change:bath" ${bathing ? 'checked' : ''}> Baignade intense aujourd'hui</label>
          ${(pool.offpeak || []).length ? '' : html`<p class="muted small">Renseignez vos heures creuses (Plus → Paramètres → Bassin) pour filtrer quand l'électricité est moins chère.</p>`}`}
      </section>`);
    slots.onDraw?.(state.days, filt);
    const handlers = {
      loc: () => app.go('settings', { poolId, tab: 'general' }),
      async expert() {
        const box = slots.advice.querySelector('#expert');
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
    };
    for (const k of ['now', 'wx', 'advice', 'filt']) if (slots[k]) bind(slots[k], handlers);
  };
  draw();
  // Suivi après traitement : carte dédiée et effet observé (doses de pH ajustées).
  app.api.call('treatmentFollowUp', { poolId }).then((f) => {
    state.effects = f.effects;
    slots.onFollowUp?.(f);
    draw();
  }, () => {});
  if (hasLoc) {
    getForecast(pool.latitude, pool.longitude)
      .then((f) => { state.days = f.days; })
      .catch(() => { state.wxError = 'Météo indisponible pour le moment.'; })
      .finally(() => draw());
  }
}

/** Première phrase d'un conseil (sans lookbehind, compatible iOS < 16.4). */
export function firstSentence(text) {
  const t = String(text ?? '');
  const m = t.match(/^.*?\.(?=\s|$)/);
  return m ? m[0] : t;
}
