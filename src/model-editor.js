// model-editor.js — root component <app-model-editor>, embedded in the host app (app-supervision).
// Vanilla Web Component, no own server, no own storage: all model data lives on fap-ldp
// (fragments in app.app_packages via ext/shacl read endpoints, contracts compiled server-side,
// writes via E11 POST /admin/apps). Drafts stay in localStorage (R2.2).
//
// Props:  base (API origin, default = same origin), fetcher (default window.sibStore?.fetchAuthn
//         then fetch), lang ('en'|'fr'), aiEndpoint (workstream 5 assistant, optional).
// Usage:  <app-model-editor base="https://api.example.com/" lang="fr"></app-model-editor>
import { createI18n } from './i18n.js';
import { createApi } from './api.js';
import { initialState, nextView } from './lib/router.js';
import './components/gallery-view.js';
import './components/model-card.js';
import './components/profile-editor.js';
import './components/test-zone.js';
import './components/publish-dialog.js';
import './components/ai-assistant.js';

const VIEW_TAG = {
  gallery: 'gallery-view',
  card: 'model-card',
  edit: 'profile-editor',
  test: 'test-zone',
  publish: 'publish-dialog'
};

export class ModelEditor extends HTMLElement {
  constructor() {
    super();
    this._state = initialState;
    this.lang = 'en';
  }

  connectedCallback() {
    if (!this.base) this.base = location.origin + '/';
    this.fetcher = this.fetcher || (typeof window !== 'undefined' && window.sibStore?.fetchAuthn) || null;
    this.i18n = createI18n(this.lang);
    this.api = createApi({ base: this.base, token: this.token, fetchImpl: this.fetcher });
    this.render();
  }

  // internal navigation: children dispatch CustomEvent('navigate', { detail: { view, source? } })
  onNavigate = (e) => {
    e.stopPropagation();
    this._state = nextView(this._state, e.detail);
    this.render();
  };

  render() {
    this.innerHTML = '';
    const h1 = document.createElement('h1');
    h1.textContent = this.i18n.t('app.title');
    this.appendChild(h1);
    const tag = VIEW_TAG[this._state.view];
    const el = document.createElement(tag);
    el.api = this.api;
    el.i18n = this.i18n;
    el.apiBase = this.base;
    if (this._state.source) el.source = this._state.source;
    if (this.aiEndpoint) el.aiEndpoint = this.aiEndpoint;
    el.addEventListener('navigate', this.onNavigate);
    this.appendChild(el);
    // assistant panel (J7) alongside edit view
    if (this._state.view === 'edit' && this.aiEndpoint) {
      const ai = document.createElement('ai-assistant');
      ai.source = this._state.source;
      ai.aiEndpoint = this.aiEndpoint;
      ai.addEventListener('navigate', this.onNavigate);
      this.appendChild(ai);
    }
  }
}

customElements.define('app-model-editor', ModelEditor);
