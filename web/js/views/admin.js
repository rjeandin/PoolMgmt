import { html, mount, bind, formData, showError } from '../dom.js';
import { badge } from '../icons.js';

const TABS = { requests: 'Demandes', accounts: 'Comptes', invite: 'Inviter', pools: 'Piscines', ai: 'IA', backup: 'Sauvegardes' };
const num = (v) => Number(String(v).replace(',', '.'));
const STATE = { pending: 'en attente', approved: 'validé', refused: 'refusé', suspended: 'suspendu' };

export async function adminView(el, app, { tab = 'requests' } = {}) {
  if (!app.state.me.isOwner) return app.go('pools');
  const body = await TAB_RENDER[tab](app);
  mount(el, html`<button class="back" data-on="click:back">‹ ${app.state.poolId ? 'Retour à la piscine' : (app.state.me?.account?.state === 'approved' ? 'Mes piscines' : 'Retour')}</button><h1>Administration</h1>
    <div class="tabs">${Object.entries(TABS).map(([k, label]) => html`<button class="${k === tab ? 'active' : ''}" data-on="click:tab" data-tab="${k}">${label}</button>`)}</div>
    <p class="error" id="err"></p>${body}`);
  const reload = () => adminView(el, app, { tab });
  const act = (action, payload) => app.api.call(action, payload).then(reload, (e) => { showError(el, e.message); });
  bind(el, {
    back: () => (app.state.poolId ? app.go('pool', { poolId: app.state.poolId }) : app.state.me?.account?.state === 'approved' ? app.go('pools') : app.boot()),
    tab: (e, n) => adminView(el, app, { tab: n.dataset.tab }),
    approve: (e, n) => act('approveAccount', { email: n.dataset.email }),
    refuse: (e, n) => confirm(`Refuser ${n.dataset.email} ?`) && act('refuseAccount', { email: n.dataset.email }),
    suspend: (e, n) => confirm(`Suspendre ${n.dataset.email} ?`) && act('suspendAccount', { email: n.dataset.email }),
    reactivate: (e, n) => act('reactivateAccount', { email: n.dataset.email }),
    max: (e, n) => act('setMaxPools', { email: n.dataset.email, n: Number(n.value) }),
    invite(e) { const f = formData(e.target); act('inviteAccount', { email: f.email.trim(), displayName: f.displayName.trim() }); },
    saveai(e) {
      const f = formData(e.target);
      const p = { provider: f.provider, gemini_model: f.gemini_model.trim(), claude_model: f.claude_model.trim() };
      for (const k of ['cap_pool', 'cap_user', 'cap_total', 'cap_eur', 'price_gemini_in', 'price_gemini_out', 'price_gemini_search', 'price_claude_in', 'price_claude_out', 'price_claude_search']) {
        p[k] = num(f[k]);
        if (!Number.isFinite(p[k])) return showError(el, 'Nombre attendu');
      }
      for (const prov of ['gemini', 'claude']) {
        if (f[prov + '_key'].trim()) p[prov + '_key'] = f[prov + '_key'].trim();
        if (f[prov + '_remove'] === 'on') p[prov + '_key'] = null;
      }
      act('saveAiSettings', p);
    },
    async backup() {
      const out = el.querySelector('#bk-res');
      out.textContent = 'Sauvegarde en cours… (jusqu\'à une minute)';
      try {
        const r = await app.api.call('backupNow', {});
        out.textContent = `✓ Dossier « ${r.folder} » : ${r.files} classeur(s) copié(s)${r.removed ? `, ${r.removed} ancienne(s) sauvegarde(s) supprimée(s)` : ''}.`;
      } catch (x) { out.textContent = ''; showError(el, x.message); }
    },
    async aitest() {
      const out = el.querySelector('#ai-test');
      out.textContent = 'Appel en cours…';
      try {
        const r = await app.api.call('aiTest', {});
        out.textContent = `✓ ${r.provider} / ${r.model} répond « ${r.reply} » (${r.tokens_in} + ${r.tokens_out} jetons).`;
      } catch (x) { out.textContent = ''; showError(el, x.message); }
    },
  });
}

const TAB_RENDER = {
  async backup() {
    return html`<section class="card"><h2>${badge('download')} Sauvegardes</h2>
      <p>Chaque sauvegarde crée un dossier daté dans <code>backups/</code> du Drive, avec une copie du classeur principal et des classeurs de mesures de l'année en cours et de la précédente. Les 12 dernières sont gardées.</p>
      <p class="muted">Automatique chaque semaine si le déclencheur <code>weeklyBackup</code> est installé (voir docs/exploitation.md).</p>
      <button data-on="click:backup">Sauvegarder maintenant</button><p id="bk-res" role="status"></p></section>`;
  },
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
  async ai(app) {
    const [s, u] = await Promise.all([app.api.call('getAiSettings', {}), app.api.call('aiUsage', {})]);
    const n = (k, label, step = '1') => html`<label for="ai-${k}">${label}</label><input id="ai-${k}" name="${k}" inputmode="decimal" data-step="${step}" value="${String(s[k]).replace('.', ',')}">`;
    const key = (prov, label, has, help) => html`<label for="ai-${prov}-key">${label}</label>
      <input id="ai-${prov}-key" name="${prov}_key" type="password" autocomplete="off" placeholder="${has ? 'Clé enregistrée ✓ (laisser vide pour la garder)' : 'Coller la clé ici'}">
      <p class="muted small">${help}</p>
      ${has ? html`<label class="check"><input type="checkbox" name="${prov}_remove"> Supprimer la clé enregistrée</label>` : html`<input type="hidden" name="${prov}_remove" value="">`}`;
    return html`<section class="card"><h2>${badge('chart')} Usage</h2>
      <p>Aujourd'hui : <strong>${u.today.calls}</strong> appel(s), ${String(u.today.eur.toFixed(2)).replace('.', ',')} € estimés.</p>
      ${u.month.length ? html`<table><thead><tr><th>Jour</th><th>Appels</th><th>Erreurs</th><th>€ estimés</th></tr></thead><tbody>${u.month.map((d) => html`<tr><td>${d.day}</td><td>${d.calls}</td><td>${d.errors}</td><td>${String(d.eur.toFixed(3)).replace('.', ',')}</td></tr>`)}</tbody></table>` : html`<p class="muted">Aucun appel ce mois-ci.</p>`}
    </section>
    <form class="card" data-on="submit:saveai"><h2>${badge('gear')} Réglages</h2>
      <label for="ai-provider">Fournisseur</label>
      <select id="ai-provider" name="provider">${[['gemini', 'Gemini (Google, offre gratuite)'], ['claude', 'Claude (Anthropic, payant à l\'usage)']].map(([k, l]) => html`<option value="${k}" ${s.provider === k ? 'selected' : ''}>${l}</option>`)}</select>
      ${key('gemini', 'Clé Gemini', s.has_gemini_key, 'Google AI Studio → Get API key. Sans moyen de paiement, aucune facturation possible : au-delà du quota gratuit, les appels sont refusés.')}
      <label for="ai-gemini_model">Modèle Gemini</label><input id="ai-gemini_model" name="gemini_model" value="${s.gemini_model}">
      ${key('claude', 'Clé Claude', s.has_claude_key, 'console.anthropic.com → API keys. Facturée à l\'usage, distincte de l\'abonnement Claude Pro.')}
      <label for="ai-claude_model">Modèle Claude</label><input id="ai-claude_model" name="claude_model" value="${s.claude_model}">
      <h2>${badge('shield')} Plafonds par jour</h2>
      ${n('cap_pool', 'Appels par piscine')}${n('cap_user', 'Appels par utilisateur (hors propriétaire)')}${n('cap_total', 'Appels au total')}${n('cap_eur', 'Budget estimé (€), 0 = sans limite')}
      <h2>${badge('euro')} Tarifs pour l'estimation</h2>
      <p class="muted small">€ par million de jetons en entrée et en sortie, et € par recherche web.</p>
      ${n('price_gemini_in', 'Gemini – entrée')}${n('price_gemini_out', 'Gemini – sortie')}${n('price_gemini_search', 'Gemini – recherche')}
      ${n('price_claude_in', 'Claude – entrée')}${n('price_claude_out', 'Claude – sortie')}${n('price_claude_search', 'Claude – recherche')}
      <p class="muted small">Version des consignes de l'IA : ${s.prompt_version}</p>
      <div class="row"><button type="submit">Enregistrer les réglages IA</button><button type="button" class="secondary" data-on="click:aitest">Tester</button></div>
      <p id="ai-test"></p>
    </form>`;
  },
  async pools(app) {
    const list = await app.api.call('listAllPools');
    if (!list.length) return html`<p class="notice">Aucune piscine.</p>`;
    return html`<section class="card"><table><tbody>${list.map((p) => html`<tr><td><strong>${p.name}</strong><br><small class="muted">${p.volume_m3} m³</small></td><td>${p.admins.join(', ')}</td></tr>`)}</tbody></table></section>`;
  },
};
