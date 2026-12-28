// Carte « Suivi des traitements » (J+1, J+2) : valeur avant / après, remesure à faire, effet observé.
import { html, mount, bind } from '../dom.js';
import { PARAM, age } from '../params.js';
import { icon, badge } from '../icons.js';

const fr = (x, d = 2) => String(Math.round(x * 10 ** d) / 10 ** d).replace('.', ',');
const qty = (t) => `${fr(t.quantity)} ${t.unit} de ${t.product_name}`;

/** Texte de l'effet observé du pH− ou du pH+ sur ce bassin. */
export function effectLines(effects, volume) {
  const V = Number(volume) || 0;
  if (!V) return [];
  const LABEL = { ph_minus_liquid: ['1 L de pH− liquide', 'baisse', 1000], ph_minus_powder: ['1 kg de pH− poudre', 'baisse', 1000], ph_plus_powder: ['1 kg de pH+', 'remonte', 1000] };
  return Object.entries(effects || {}).filter(([k, e]) => LABEL[k] && e.per10m3 > 0).map(([k, e]) => {
    const [what, verb, base] = LABEL[k];
    const delta = 0.1 * (base / (V / 10)) / e.per10m3;
    return `${what} ${verb} le pH d'environ ${fr(delta)} sur ${fr(V, 1)} m³ (${e.n} correction${e.n > 1 ? 's' : ''} suivie${e.n > 1 ? 's' : ''}).`;
  });
}

export function followUpCard(el, app, poolId, f, volume, canWrite) {
  if (!el?.isConnected) return;
  const now = Date.now();
  const shown = (f?.recent || []).filter((x) => x.status !== 'missed' && now - Date.parse(x.treatment.done_at) < 3 * 86400000);
  const lines = effectLines(f?.effects, volume);
  if (!shown.length && !lines.length) { mount(el, html``); return; }
  const item = (x) => {
    const p = PARAM[x.param];
    const when = age(x.treatment.done_at);
    if (x.status === 'done') {
      const d = x.before ? x.after.value - x.before.value : null;
      const good = d === null ? null : d * x.direction > 0;
      return html`<li class="lvl-${good === null ? 'none' : good ? 'ok' : 'warn'}"><span class="grow">${p.label} ${x.before ? html`${fr(x.before.value)} → ` : ''}<strong>${fr(x.after.value)}</strong>${d !== null ? ` (${d > 0 ? '+' : ''}${fr(d)})` : ''}
        <br><small class="muted">${qty(x.treatment)}, ${when}${good === false ? ' · effet inverse de celui attendu : vérifiez la mesure ou le produit' : ''}</small></span></li>`;
    }
    if (x.status === 'waiting') {
      const h = Math.max(1, Math.ceil((Date.parse(x.treatment.done_at) + 6 * 3600000 - now) / 3600000));
      return html`<li class="lvl-none"><span class="grow">Remesurer le ${p.label} dans ${h} h environ<br><small class="muted">${qty(x.treatment)}, ${when}${x.before ? ` · avant : ${fr(x.before.value)}` : ''}</small></span></li>`;
    }
    return html`<li class="lvl-warn"><span class="grow"><strong>Remesurer le ${p.label}</strong><br><small class="muted">${qty(x.treatment)}, ${when}${x.before ? ` · avant : ${fr(x.before.value)}` : ''}</small></span>
      ${canWrite ? html`<button class="small secondary" data-on="click:measure">Mesurer</button>` : ''}</li>`;
  };
  mount(el, html`<section class="card" id="suivi"><h2>${badge('task')} Suivi des traitements</h2>
    ${shown.length ? html`<ul class="kv">${shown.map(item)}</ul>` : ''}
    ${lines.length ? html`<p class="small"><strong>Chez vous :</strong> ${lines.map((l) => html`${l} `)}<br><span class="muted">Les doses de pH conseillées en tiennent compte dès 3 corrections suivies.</span></p>` : ''}
  </section>`);
  bind(el, { measure: () => app.go('measure', { poolId }) });
}
