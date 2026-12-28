import { html, mount, bind, formData, showError } from '../dom.js';
import { badge } from '../icons.js';
import { roleLabel } from './pools.js';

const ROLES = ['admin', 'user', 'reader'];
const STATUS = { active: 'actif', pending: 'en attente de validation' };

export async function membersView(el, app, { poolId }) {
  const pool = app.state.me.pools.find((x) => x.id === poolId);
  if (!pool) return app.go('pools');
  const isAdmin = pool.role === 'admin';
  const members = await app.api.call('listMembers', { poolId });
  const roleSelect = (m) => html`<select aria-label="Rôle de ${m.email}" data-on="change:role" data-email="${m.email}">
    ${ROLES.map((r) => html`<option value="${r}" ${r === m.role ? 'selected' : ''}>${roleLabel(r)}</option>`)}</select>`;
  mount(el, html`<h1>Membres – ${pool.name}</h1>
    <p class="error" id="err"></p>
    <section class="card"><table><tbody>
      ${members.map((m) => html`<tr><td>${m.email}<br><small class="muted">${STATUS[m.status] || m.status}</small></td>
        <td>${isAdmin ? roleSelect(m) : roleLabel(m.role)}</td>
        <td>${isAdmin ? html`<button class="danger" data-on="click:remove" data-email="${m.email}">Retirer</button>` : ''}</td></tr>`)}
    </tbody></table></section>
    ${isAdmin ? html`<section class="card"><h2>${badge('users')} Inviter</h2>
      <form data-on="submit:invite">
        <label for="email">Adresse Gmail</label><input id="email" name="email" type="email" required autocomplete="off">
        <label for="role">Rôle</label><select id="role" name="role">${ROLES.map((r) => html`<option value="${r}" ${r === 'user' ? 'selected' : ''}>${roleLabel(r)}</option>`)}</select>
        <p class="muted">Si cette adresse n'a pas encore accès à l'application, le propriétaire devra d'abord la valider.</p>
        <button type="submit">Inviter</button>
      </form></section>` : ''}
    <button class="secondary" data-on="click:back">Retour</button>`);
  const err = (e) => { showError(el, e.message); };
  const reload = () => membersView(el, app, { poolId });
  bind(el, {
    back: () => app.go('pool', { poolId }),
    async invite(e) {
      const f = formData(e.target);
      try { await app.api.call('inviteMember', { poolId, email: f.email.trim(), role: f.role }); await reload(); } catch (x) { err(x); }
    },
    async role(e, node) {
      try { await app.api.call('setMemberRole', { poolId, email: node.dataset.email, role: node.value }); await app.boot(poolId, false); await reload(); } catch (x) { err(x); }
    },
    async remove(e, node) {
      if (!confirm(`Retirer ${node.dataset.email} de cette piscine ?`)) return;
      try { await app.api.call('removeMember', { poolId, email: node.dataset.email }); await reload(); } catch (x) { err(x); }
    },
  });
}
