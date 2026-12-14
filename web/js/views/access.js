import { html, mount, bind, formData } from '../dom.js';

const MESSAGES = {
  pending: 'Votre demande est en attente de validation par le propriétaire. Vous recevrez l\'accès dès qu\'elle sera acceptée.',
  refused: 'Votre demande a été refusée. Vous pourrez en faire une nouvelle 30 jours après le refus.',
  suspended: 'Votre compte est suspendu. Contactez le propriétaire de l\'application.',
};

export function accessView(el, app) {
  const { me } = app.state;
  if (me.account) {
    mount(el, html`<section class="card"><h1>Accès</h1><p class="notice">${MESSAGES[me.account.state] || ''}</p>
      <p class="muted">Compte : ${me.email}</p></section>`);
    return;
  }
  mount(el, html`<section class="card">
    <h1>Demander l'accès</h1>
    <p class="muted">Connecté en tant que ${me.email}. Le propriétaire recevra votre demande par e-mail.</p>
    <form data-on="submit:send">
      <label for="displayName">Nom affiché</label>
      <input id="displayName" name="displayName" maxlength="60" required value="${me.name || ''}">
      <label for="message">Message</label>
      <textarea id="message" name="message" maxlength="500" rows="3" placeholder="Facultatif : qui êtes-vous, quelle piscine ?"></textarea>
      <p class="error" id="err"></p>
      <button type="submit">Demander l'accès</button>
    </form>
  </section>`);
  bind(el, {
    async send(e) {
      const f = formData(e.target);
      try {
        await app.api.call('requestAccess', { displayName: f.displayName.trim(), message: f.message.trim() });
        await app.boot();
      } catch (err) { el.querySelector('#err').textContent = err.message; }
    },
  });
}
