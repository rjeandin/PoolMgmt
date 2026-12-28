import { html, mount } from '../dom.js';
import { renderLoginButton } from '../auth.js';

export function loginView(el, app) {
  mount(el, html`<section class="card">
    <img src="icons/icon.svg" alt="" class="login-logo"><h1 style="text-align:center">Bienvenue sur PoolMgmt</h1>
    <p>Suivi de piscine : mesures, traitements, entretien.</p>
    <p class="muted">Connectez-vous avec votre compte Google. L'accès est ouvert après validation par le propriétaire.</p>
    <div id="gsi-button"></div>
    <p class="muted"><a href="confidentialite.html">Règles de confidentialité</a></p>
  </section>`);
  renderLoginButton(el.querySelector('#gsi-button'), app.authOptions).catch((e) => app.fail(e));
}
