import { html, mount } from '../dom.js';
import { renderLoginButton } from '../auth.js';

export function loginView(el, app) {
  mount(el, html`<section class="card">
    <h1>Bienvenue</h1>
    <p>Suivi de piscine : mesures, traitements, entretien.</p>
    <p class="muted">Connectez-vous avec votre compte Google. L'accès est ouvert après validation par le propriétaire.</p>
    <div id="gsi-button"></div>
  </section>`);
  renderLoginButton(el.querySelector('#gsi-button'), app.authOptions).catch((e) => app.fail(e));
}
