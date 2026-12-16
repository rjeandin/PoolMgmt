// Écran « Remise en service guidée » : plan jour par jour, étapes cochées partagées entre les membres.
import { html, mount, bind } from '../dom.js';
import { restartPlan, progressOf } from '../restart.js';

const today = () => new Date().toLocaleDateString('sv-SE');

export async function restartView(el, app, { poolId }) {
  const d = await app.api.call('getPoolDetails', { poolId });
  const canWrite = d.role !== 'reader';
  let progress = d.pool.restart_progress || { started: '', done: [] };
  const plan = restartPlan({ volume: d.pool.volume_m3, regime: d.regime, latest: d.latest, bands: d.bands, products: d.products,
    equipment: d.equipment, threshold: d.pool.restart_threshold });

  let error = '';
  let handlers = {};
  const draw = () => {
    const done = new Set(progress.done);
    const p = progressOf(plan, progress.done);
    const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
    mount(el, html`<button class="back" data-on="click:back">‹ Accueil</button>
      <h1>Remise en service</h1>
      ${error ? html`<p class="error" role="alert">${error}</p>` : ''}
      <section class="card">
        <p><strong>${p.done}</strong> étape(s) sur ${p.total}${progress.started ? ` · commencée le ${new Date(progress.started + 'T12:00:00').toLocaleDateString('fr-FR')}` : ''}</p>
        <span class="bar" role="progressbar" aria-label="Avancement" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i class="ok" style="width:${pct}%"></i></span>
        <p class="muted small">Doses calculées pour ${d.pool.volume_m3 ? `${String(d.pool.volume_m3).replace('.', ',')} m³` : 'un volume inconnu'} et votre traitement ; la notice du produit fait foi. Les étapes cochées sont visibles par tous les membres.</p>
        ${canWrite && p.done ? html`<button type="button" class="ghost small" data-on="click:reset">Tout décocher</button>` : ''}
      </section>
      ${plan.map((phase) => html`<section class="card restart-phase">
        <h2><span class="pill">${phase.day}</span> ${phase.title}</h2>
        <ul class="restart-steps">${phase.steps.map((s) => html`<li class="${done.has(s.id) ? 'done' : ''}">
          <label for="rs-${s.id}"><input type="checkbox" id="rs-${s.id}" data-on="change:tick" data-id="${s.id}" ${done.has(s.id) ? 'checked' : ''} ${canWrite ? '' : 'disabled'}>
            <strong>${s.title}</strong></label>
          <p>${s.text}</p>
          ${s.warn ? html`<p class="warn-list small">${s.warn}</p>` : ''}
          ${canWrite && s.action === 'measure' ? html`<button type="button" class="secondary small" data-on="click:measure">Mesurer</button>` : ''}
          ${canWrite && s.action === 'treatment' ? html`<button type="button" class="secondary small" data-on="click:treat" data-id="${s.id}">Noter ce traitement</button>` : ''}
          ${s.action === 'season' && d.role === 'admin' ? html`<button type="button" class="secondary small" data-on="click:season">Changer l'état de la saison</button>` : ''}
        </li>`)}</ul></section>`)}`);
    bind(el, handlers);
  };

  // Coches rapides : seule la réponse de la dernière demande est appliquée.
  let seq = 0;
  const save = async (next, focusId, change) => {
    const before = progress;
    const mine = ++seq;
    progress = next;
    error = '';
    draw();
    if (focusId) el.querySelector(`#rs-${focusId}`)?.focus();
    try { const r = await app.api.call('setRestartProgress', { poolId, ...(change || next) }); if (mine === seq) progress = r; }
    catch (x) { if (mine === seq) { progress = before; error = x.message; } }
    if (mine !== seq) return;
    draw();
    if (focusId) el.querySelector(`#rs-${focusId}`)?.focus();
  };
  const step = (id) => plan.flatMap((p) => p.steps).find((s) => s.id === id);

  handlers = {
    back: () => app.go('pool', { poolId }),
    tick: (e, n) => {
      const set = new Set(progress.done);
      if (n.checked) set.add(n.dataset.id); else set.delete(n.dataset.id);
      save({ started: progress.started || today(), done: [...set] }, n.dataset.id, { step: n.dataset.id, checked: n.checked });
    },
    reset: () => save({ started: '', done: [] }),
    measure: () => app.go('measure', { poolId }),
    treat: (e, n) => app.go('treatment', { poolId, prefill: step(n.dataset.id)?.prefill || null }),
    season: () => app.go('settings', { poolId, tab: 'season' }),
  };
  draw();
}
