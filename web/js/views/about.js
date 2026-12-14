import { html, mount } from '../dom.js';
import { APP_VERSION } from '../version.js';

export function aboutView(el, app) {
  mount(el, html`<h1>À propos</h1><section class="card">
    <p>PoolMgmt – suivi de piscine.</p>
    <p>Page v${APP_VERSION} · Serveur v${app.api.serverVersion || '?'}</p>
    <p><a href="https://github.com/rjeandin/PoolMgmt/blob/main/CHANGELOG.md" target="_blank" rel="noopener">Journal des versions</a> · <a href="confidentialite.html">Règles de confidentialité</a></p>
  </section>`);
}
