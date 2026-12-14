import { html, mount, bind, formData } from '../dom.js';

const ROLE_LABEL = { admin: 'Admin', user: 'Utilisateur', reader: 'Lecture seule' };
export const roleLabel = (r) => ROLE_LABEL[r] || r;

export function poolsView(el, app) {
  const { pools } = app.state.me;
  const last = localStorage.getItem('pm.lastPool');
  mount(el, html`<h1>Mes piscines</h1>
    ${pools.length ? '' : html`<p class="notice">Aucune piscine pour l'instant. Créez la vôtre ou attendez une invitation.</p>`}
    ${pools.map((p) => html`<div class="card link pool-card ${p.id === last ? 'highlight' : ''}" data-on="click:open" data-id="${p.id}">
      <strong>${p.name}</strong> <span class="pill">${roleLabel(p.role)}</span></div>`)}
    <details class="card"><summary>Créer une piscine</summary>
      <form data-on="submit:create">
        <label for="name">Nom</label><input id="name" name="name" maxlength="60" required>
        <label for="volume">Volume (m³)</label><input id="volume" name="volume_m3" type="number" inputmode="decimal" min="1" max="2000" step="0.1" required>
        <p class="error" id="err"></p>
        <button type="submit">Créer</button>
      </form>
    </details>`);
  bind(el, {
    open: (e, node) => app.openPool(node.dataset.id),
    async create(e) {
      const f = formData(e.target);
      try {
        const p = await app.api.call('createPool', { name: f.name.trim(), volume_m3: Number(f.volume_m3) });
        await app.boot(p.id);
      } catch (err) { el.querySelector('#err').textContent = err.message; }
    },
  });
}

export function poolHomeView(el, app, { poolId }) {
  const p = app.state.me.pools.find((x) => x.id === poolId);
  if (!p) return app.go('pools');
  mount(el, html`<h1>${p.name}</h1>
    <section class="card"><p>Votre rôle : <span class="pill">${roleLabel(p.role)}</span></p>
      <p class="muted">Le tableau de bord (mesures, conseils, météo) arrive dans la prochaine version.</p>
      <div class="row"><button data-on="click:members">Membres</button>
      ${app.state.me.pools.length > 1 ? html`<button class="secondary" data-on="click:back">Toutes les piscines</button>` : ''}</div>
    </section>`);
  bind(el, { members: () => app.go('members', { poolId }), back: () => app.go('pools') });
}
