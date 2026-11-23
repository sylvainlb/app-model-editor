// app-shell.js — hash routing: #/ gallery (écran 1), #/model/core, #/model/<slug> (écran 2).
// English pivot UI, locales via i18n (R2.1). The SHACL contract is only ever displayed
// read-only (R2.3); editing lands in J6 (écrans 3–5).
import { createI18n } from '../i18n.js';
import { createApi } from '../api.js';
import './gallery-view.js';
import './model-card.js';
import './profile-editor.js';
import './test-zone.js';
import './publish-dialog.js';

const params = new URLSearchParams(location.search);

export class AppShell extends HTMLElement {
  connectedCallback() {
    this.i18n = createI18n(params.get('lang') || 'en');
    this.apiBase = (params.get('base') || location.origin + '/').replace(/\/?$/, '/');
    this.api = createApi({
      base: this.apiBase,
      token: localStorage.getItem('app-model-editor:token') || ''
    });
    this.render();
    window.addEventListener('hashchange', () => this.render());
  }

  render() {
    const route = location.hash || '#/';
    this.innerHTML = '';
    const h1 = document.createElement('h1');
    h1.textContent = this.i18n.t('app.title');
    this.appendChild(h1);
    if (route === '#/' || route === '#') {
      const g = document.createElement('gallery-view');
      g.api = this.api; g.i18n = this.i18n; g.apiBase = this.apiBase;
      this.appendChild(g);
    } else {
      let m = route.match(/^#\/model\/(core|[^/]+)$/);
      if (m) {
        const c = document.createElement('model-card');
        c.api = this.api; c.i18n = this.i18n; c.apiBase = this.apiBase;
        c.source = m[1];
        this.appendChild(c);
        return;
      }
      m = route.match(/^#\/model\/(core|[^/]+)\/(edit|test|publish)$/);
      if (m) {
        const tag = { edit: 'profile-editor', test: 'test-zone', publish: 'publish-dialog' }[m[2]];
        const c = document.createElement(tag);
        c.api = this.api; c.i18n = this.i18n; c.apiBase = this.apiBase;
        c.source = m[1];
        this.appendChild(c);
      }
    }
  }
}

customElements.define('app-shell', AppShell);
