// Cartes « santé de l'eau » de l'accueil : note, illustration, balance de Taylor, chlore, algues.
import { html, mount, bind } from '../dom.js';
import { icon } from '../icons.js';
import { taylor, taylorGeometry, balanceAdvice, VERDICT, chlorineEfficiency, algaeRisk, RISK, healthScore, waterLook } from '../health.js';

const f1 = (x, d = 1) => (x === null || x === undefined ? '–' : String(Math.round(x * 10 ** d) / 10 ** d).replace('.', ','));
const LV = { ok: 'Bon', warn: 'Moyen', bad: 'Faible', none: '–' };
const LOOK = { clear: 'Eau limpide', hazy: 'Eau à surveiller', green: 'Risque d\'eau verte', unknown: 'État inconnu' };

/** Valeurs simples { param: nombre } depuis latest. */
export const valuesOf = (latest) => Object.fromEntries(Object.entries(latest || {}).map(([k, x]) => [k, x?.value]).filter(([, v]) => typeof v === 'number'));

/** Anneau de note 0–100. */
function ring(score, level) {
  const r = 34, c = 2 * Math.PI * r, p = score === null ? 0 : score / 100;
  return html`<svg class="ring ${level}" viewBox="0 0 84 84" width="96" height="96" role="img" aria-label="Note de santé ${score ?? 'inconnue'} sur 100">
    <circle cx="42" cy="42" r="${r}" class="ring-bg"/><circle cx="42" cy="42" r="${r}" class="ring-fg" stroke-dasharray="${(p * c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 42 42)"/>
    <text x="42" y="47" text-anchor="middle" class="ring-txt">${score ?? '–'}</text></svg>`;
}

/** Petit dessin de bassin : couleur d'eau selon l'état, bâche et abri si présents. */
function poolPicture(look, { cover, shelter }) {
  return html`<svg class="poolpic look-${look}" viewBox="0 0 160 96" width="160" height="96" role="img" aria-label="${LOOK[look]}">
    ${shelter ? html`<path d="M8 52 Q80 ${shelter.closed ? 2 : 14} 152 52" class="pp-shelter ${shelter.closed ? 'closed' : 'open'}"/>` : ''}
    <rect x="14" y="50" width="132" height="38" rx="8" class="pp-rim"/>
    <rect x="20" y="55" width="120" height="28" rx="5" class="pp-water"/>
    <path d="M28 66 q8 -4 16 0 t16 0 t16 0 t16 0 t16 0 t16 0" class="pp-wave"/>
    ${cover?.on ? html`<rect x="20" y="55" width="120" height="28" rx="5" class="pp-cover ${cover.opaque ? 'opaque' : ''}"/>` : ''}
  </svg>`;
}

export function healthTop(el, ctx) {
  const { hs, look, cover, shelter } = ctx;
  mount(el, html`<section class="card health" id="sante"><h2>${icon('target', 20)} Santé de l'eau</h2>
    <div class="health-top">${ring(hs.score, hs.level)}${poolPicture(look, { cover, shelter })}</div>
    <p class="health-look">${LOOK[look]}${cover?.on ? ' · bâche posée' : ''}${shelter ? (shelter.closed ? ' · abri fermé' : ' · abri ouvert') : ''}</p>
    <ul class="subs">${hs.parts.map((p) => html`<li><span>${p.label}</span><span class="bar"><i class="${p.score === null ? 'none' : p.score >= 80 ? 'ok' : p.score >= 55 ? 'warn' : 'bad'}" style="width:${p.score ?? 0}%"></i></span><small>${p.score ?? '–'}</small></li>`)}</ul>
  </section>`);
}

/** Abaque de Taylor (SVG) : TAC, pH, dureté ; droite TAC→dureté ; pH d'équilibre et pH mesuré. */
function taylorSvg(t) {
  const W = 300, H = 240, top = 20, h = 200;
  const g = taylorGeometry(t, h, top);
  const xL = 50, xM = 150, xR = 250;
  const clampY = (y) => Math.max(top - 6, Math.min(top + h + 6, y));
  const taTicks = [20, 40, 80, 120, 200, 400], hTicks = [50, 100, 200, 400, 800, 1600];
  const phTicks = [6.6, 6.8, 7.0, 7.2, 7.4, 7.6, 7.8, 8.0, 8.2, 8.4].filter((p) => g.yPH(p) >= top - 2 && g.yPH(p) <= top + h + 2);
  const yA = clampY(g.yTA(t.alk)), yHh = clampY(g.yH(t.hardness)), yEq = clampY(g.yPH(t.phEq));
  const yPh = t.ph === null ? null : clampY(g.yPH(t.ph));
  const zone = [clampY(g.yPH(t.phEq + 0.3)), clampY(g.yPH(t.phEq - 0.3))];
  return html`<svg class="taylor" viewBox="0 0 ${W} ${H}" role="img" aria-label="Balance de Taylor : pH d'équilibre ${f1(t.phEq)}, pH mesuré ${f1(t.ph)}">
    <rect x="${xM - 9}" y="${Math.min(...zone)}" width="18" height="${Math.abs(zone[1] - zone[0])}" class="tz"/>
    ${[xL, xM, xR].map((x) => html`<line x1="${x}" y1="${top}" x2="${x}" y2="${top + h}" class="tax"/>`)}
    ${taTicks.map((v) => html`<line x1="${xL - 4}" x2="${xL}" y1="${g.yTA(v)}" y2="${g.yTA(v)}" class="tk"/><text x="${xL - 7}" y="${g.yTA(v) + 3}" text-anchor="end" class="tl">${v}</text>`)}
    ${hTicks.map((v) => html`<line x1="${xR}" x2="${xR + 4}" y1="${g.yH(v)}" y2="${g.yH(v)}" class="tk"/><text x="${xR + 7}" y="${g.yH(v) + 3}" class="tl">${v}</text>`)}
    ${phTicks.map((v) => html`<line x1="${xM - 4}" x2="${xM + 4}" y1="${g.yPH(v)}" y2="${g.yPH(v)}" class="tk"/><text x="${xM + 7}" y="${g.yPH(v) + 3}" class="tl">${f1(v)}</text>`)}
    <line x1="${xL}" y1="${yA}" x2="${xR}" y2="${yHh}" class="tline"/>
    <circle cx="${xL}" cy="${yA}" r="5" class="tpt"/><circle cx="${xR}" cy="${yHh}" r="5" class="tpt"/>
    <path d="M${xM - 7} ${yEq} l7 -7 l7 7 l-7 7 z" class="teq"/>
    ${yPh === null ? '' : html`<circle cx="${xM}" cy="${yPh}" r="6" class="tph ${t.verdict}"/>`}
    <text x="${xL}" y="${top + h + 18}" text-anchor="middle" class="th">TAC</text>
    <text x="${xM}" y="${top + h + 18}" text-anchor="middle" class="th">pH</text>
    <text x="${xR}" y="${top + h + 18}" text-anchor="middle" class="th">${t.hardnessKind === 'ch' ? 'Dureté Ca' : 'TH'}</text>
  </svg>`;
}

export function taylorCard(el, v) {
  const t0 = taylor(v);
  if (!t0) {
    mount(el, html`<section class="card" id="equilibre"><h2>${icon('target', 20)} Équilibre de l'eau</h2>
      <p class="muted">Mesurez le TAC et la dureté (calcique ou totale) pour voir la balance de Taylor.</p></section>`);
    return;
  }
  const vals = { ...v };
  const hk = t0.hardnessKind;
  const SL = [['ph', 'pH', 6.6, 8.4, 0.1, 1], ['ta', 'TAC (ppm)', 20, 300, 5, 0], [hk, hk === 'ch' ? 'Dureté calcique (ppm)' : 'TH (ppm)', 50, 1200, 10, 0], ['temp', 'Température (°C)', 5, 35, 1, 0]];
  const start = (k, lo) => vals[k] ?? (k === 'temp' ? 25 : k === 'ph' ? 7.4 : lo);
  const body = (t, sim) => {
    const vd = t.verdict ? VERDICT[t.verdict] : null;
    return html`${sim ? html`<p class="pill">Simulation</p>` : ''}
      ${vd ? html`<p class="verdict ${vd.level}"><strong>${vd.label}</strong> · indice ${f1(t.lsi, 2)}<br><small>${vd.text}</small></p>` : html`<p class="muted">Mesurez le pH pour situer l'eau.</p>`}
      ${taylorSvg(t)}
      <p class="legend-t"><span><i class="k-eq"></i>pH d'équilibre ${f1(t.phEq)}</span>${t.ph !== null ? html`<span><i class="k-ph"></i>pH ${sim ? 'simulé' : 'mesuré'} ${f1(t.ph)}</span>` : ''}<span><i class="k-z"></i>zone équilibrée</span></p>
      ${vd ? html`<p><strong>${balanceAdvice(t)}</strong></p>` : ''}
      <p class="muted small">Calcul de Langelier à ${f1(t.temp, 0)} °C${t.tempAssumed ? ' (température supposée)' : ''}${t.hardnessKind === 'th' ? ', avec la dureté totale (TH) faute de dureté calcique' : ''}${vals.cya ? ', TAC corrigé du stabilisant' : ''}.</p>`;
  };
  mount(el, html`<section class="card" id="equilibre"><h2>${icon('target', 20)} Équilibre de l'eau</h2>
    <div class="tv">${body(t0, false)}</div>
    <details><summary>Et si… (simuler une correction)</summary>
      ${SL.map(([k, label, lo, hi, step, dec]) => html`<label class="slider">${label} <strong data-out="${k}">${f1(start(k, lo), dec)}</strong>
        <input type="range" min="${lo}" max="${hi}" step="${step}" value="${start(k, lo)}" data-k="${k}" data-dec="${dec}" data-on="input:sim"></label>`)}
      <button class="small ghost" data-on="click:reset">Revenir aux valeurs mesurées</button>
    </details></section>`);
  const tv = el.querySelector('.tv');
  bind(el, {
    sim(e) {
      const k = e.target.dataset.k;
      vals[k] = Number(e.target.value);
      el.querySelector(`[data-out="${k}"]`).textContent = f1(vals[k], Number(e.target.dataset.dec));
      const t = taylor({ ...vals, ph: vals.ph ?? 7.4 });
      if (t) mount(tv, body(t, true));
    },
    reset() {
      Object.keys(vals).forEach((k) => delete vals[k]); Object.assign(vals, v);
      el.querySelectorAll('input[data-k]').forEach((i) => { const sl = SL.find((x) => x[0] === i.dataset.k); i.value = start(sl[0], sl[2]); el.querySelector(`[data-out="${sl[0]}"]`).textContent = f1(start(sl[0], sl[2]), sl[5]); });
      mount(tv, body(t0, false));
    },
  });
}

export function chlorineCard(el, v, regime) {
  const e = chlorineEfficiency(v, regime);
  if (!e.relevant) { mount(el, html``); return; }
  const KIND = { stabilized: 'Chlore stabilisé (galets, dichlore)', unstabilized: 'Chlore non stabilisé (liquide, hypochlorite)', other: 'Chlore' };
  const row = (label, value, level, hint) => html`<li class="lvl-${level || 'none'}"><span class="grow">${label}<br><small class="muted">${hint}</small></span><strong>${value}</strong></li>`;
  mount(el, html`<section class="card" id="chlore"><h2>${icon('flask', 20)} Efficacité du chlore</h2>
    <p class="pill">${KIND[e.kind]}</p>
    <ul class="kv">
      ${e.ratio !== null ? row('Chlore libre / stabilisant', `${f1(e.ratio)} %`, e.ratioLevel, 'Au moins 7,5 % pour que le chlore agisse vraiment') : ''}
      ${e.kind === 'unstabilized' && (e.cya === null || e.cya === 0) && e.fc !== null ? row('Chlore libre', `${f1(e.fc)} mg/L`, e.fc >= 1 ? 'ok' : 'bad', 'Sans stabilisant, il agit pleinement mais se dégrade à la lumière') : ''}
      ${e.cya !== null ? row('Stabilisant', `${f1(e.cya, 0)} ppm`, e.cyaNote, e.kind === 'unstabilized' ? 'Cible 0 à 20 ppm en chlore non stabilisé' : 'Cible 30 à 50 ppm en chlore stabilisé') : ''}
      ${e.cc !== null ? row('Chlore combiné (chloramines)', `${f1(e.cc, 2)} mg/L`, e.ccLevel, '0,2 mg/L au plus ; au-delà, chloration choc') : ''}
      ${e.orp !== null ? row('Redox (ORP)', `${f1(e.orp, 0)} mV`, e.orpLevel, '650 à 750 mV : bon pouvoir désinfectant') : ''}
    </ul>
    ${e.fc === null && e.orp === null ? html`<p class="muted">Mesurez le chlore libre (et le stabilisant) pour évaluer son efficacité.</p>` : ''}
  </section>`);
}

export function algaeCard(el, risk) {
  const R = RISK[risk.level];
  mount(el, html`<section class="card" id="algues"><h2>${icon('alert', 20)} Risque d'algues</h2>
    <p class="verdict ${R.level}"><strong>${R.label}</strong> · ${risk.score}/100${risk.main ? html`<br><small>Surtout : ${risk.main.why}</small>` : ''}</p>
    <ul class="factors">${risk.factors.map((x) => html`<li><span class="grow">${x.label}<br><small class="muted">${x.why}</small></span>
      <span class="bar" aria-label="${x.points} sur ${x.max}"><i class="${x.points / x.max >= 0.6 ? 'bad' : x.points > 0 ? 'warn' : 'ok'}" style="width:${Math.round((x.points / x.max) * 100)}%"></i></span></li>`)}</ul>
    <h3>À faire</h3><ul>${risk.actions.map((a) => html`<li>${a}</li>`)}</ul>
  </section>`);
}

/** Calcule tout ce dont les cartes ont besoin. */
export function healthModel(d, { days = null, filtration = null } = {}) {
  const v = valuesOf(d.latest);
  const eq = d.equipment || {};
  const coverEq = eq.cover && eq.cover.subtype !== 'none' ? eq.cover : null;
  const shelterEq = eq.shelter && eq.shelter.subtype !== 'none' ? eq.shelter : null;
  const cover = coverEq ? { on: d.cover_state ? d.cover_state.on : false, opaque: coverEq.subtype === 'bubble_opaque' || /noir/i.test(coverEq.details?.color || ''), known: !!d.cover_state } : null;
  const shelter = shelterEq ? { present: true, closed: d.shelter_state ? !d.shelter_state.open : true, known: !!d.shelter_state } : null;
  const daysSinceShock = d.last_shock_at ? Math.floor((Date.now() - Date.parse(d.last_shock_at)) / 86400000) : null;
  const t = taylor(v);
  const risk = algaeRisk({ values: v, bands: d.bands, regime: d.regime, days, filtration, daysSinceShock, cover, shelter });
  const hs = healthScore(d.latest, { taylor: t, risk: Object.keys(v).length ? risk : null });
  return { v, t, risk, hs, look: waterLook(hs.score, risk), cover, shelter };
}
