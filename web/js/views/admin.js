import { html, mount, bind, formData } from '../dom.js';

const TABS = { requests: 'Demandes', accounts: 'Comptes', invite: 'Inviter', pools: 'Piscines' };
const STATE = { pending: 'en attente', approved: 'validé', refused: 'refusé', suspended: 'suspendu' };

export async function adminView(el, app, { tab = 'requests' } = {}) {
  if (!app.state.me.isOwner) return app.go('pools');
  const body = await TAB_RENDER[tab](app);
  mount(el, html`<h1>Administration</h1>
    <div class="tabs">${Object.entries(TABS).map(([k, label]) => html`<button class="${k === tab ? 'active' : ''}" data-on="click:tab" data-tab="${k}">${label}</button>`)}</div>
    <p class="error" id="err"></p>${body}`);
  const reload = () => adminView(el, app, { tab });
  const act = (action, payload) => app.api.call(action, payload).then(reload, (e) => { el.querySelector('#err').textContent = e.message; });
  bind(el, {
    tab: (e, n) => adminView(el, app, { tab: n.dataset.tab }),
    approve: (e, n) => act('approveAccount', { email: n.dataset.email }),
    refuse: (e, n) => confirm(`Refuser ${n.dataset.email} ?`) && act('refuseAccount', { email: n.dataset.email }),
    suspend: (e, n) => confirm(`Suspendre ${n.dataset.email} ?`) && act('suspendAccount', { email: n.dataset.email }),
    reactivate: (e, n) => act('reactivateAccount', { email: n.dataset.email }),
    max: (e, n) => act('setMaxPools', { email: n.dataset.email, n: Number(n.value) }),
    invite(e) { const f = formData(e.target); act('inviteAccount', { email: f.email.trim(), displayName: f.displayName.trim() }); },
  });
}

const TAB_RENDER = {
  async requests(app) {
    const list = await app.api.call('listAccounts', { state: 'pending' });
    if (!list.length) return html`<p class="notice">Aucune demande en attente.</p>`;
    return html`${list.map((a) => html`<section class="card"><strong>${a.display_name || a.email}</strong><br>${a.email}
      ${a.request_message ? html`<p class="muted">« ${a.request_message} »</p>` : ''}
      <div class="row"><button data-on="click:approve" data-email="${a.email}">Accepter</button>
      <button class="danger" data-on="click:refuse" data-email="${a.email}">Refuser</button></div></section>`)}`;
  },
  async accounts(app) {
    const list = await app.api.call('listAccounts', {});
    return html`<section class="card"><table><tbody>${list.map((a) => html`<tr>
      <td>${a.email}<br><small class="muted">${STATE[a.state] || a.state}${a.last_login_at ? ' · vu ' + String(a.last_login_at).slice(0, 10) : ''}</small></td>
      <td><input type="number" min="0" max="50" value="${a.max_pools === '' ? 3 : a.max_pools}" aria-label="Piscines max ${a.email}" data-on="change:max" data-email="${a.email}" style="width:5rem"></td>
      <td>${a.email === app.state.me.email ? '' : a.state === 'approved'
        ? html`<button class="danger" data-on="click:suspend" data-email="${a.email}">Suspendre</button>`
        : html`<button data-on="click:reactivate" data-email="${a.email}">Activer</button>`}</td></tr>`)}</tbody></table></section>`;
  },
  async invite() {
    return html`<section class="card"><form data-on="submit:invite">
      <label for="inv-email">Adresse Gmail</label><input id="inv-email" name="email" type="email" required>
      <label for="inv-name">Nom affiché</label><input id="inv-name" name="displayName" maxlength="60">
      <p class="muted">Le compte est validé tout de suite et la personne reçoit le lien par e-mail.</p>
      <button type="submit">Inviter</button></form></section>`;
  },
  async pools(app) {
    const list = await app.api.call('listAllPools');
    if (!list.length) return html`<p class="notice">Aucune piscine.</p>`;
    return html`<section class="card"><table><tbody>${list.map((p) => html`<tr><td><strong>${p.name}</strong><br><small class="muted">${p.volume_m3} m³</small></td><td>${p.admins.join(', ')}</td></tr>`)}</tbody></table></section>`;
  },
};
