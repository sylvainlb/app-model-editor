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
import { initialState, nextView, stateFromUrl, urlFor } from './lib/router.js';
import './components/gallery-view.js';
import './components/model-card.js';
import './components/profile-editor.js';
import './components/test-zone.js';
import './components/publish-dialog.js';
import './components/ai-assistant.js';
import './components/sources-view.js';

const VIEW_TAG = {
  gallery: 'gallery-view',
  card: 'model-card',
  edit: 'profile-editor',
  test: 'test-zone',
  publish: 'publish-dialog',
  source: 'sources-view'
};

export class ModelEditor extends HTMLElement {
  constructor() {
    super();
    this._state = initialState;
    this.lang = 'en';
  }

  connectedCallback() {
    if (!this.base) this.base = location.origin + '/';
    // rev 4.6: the sources table (states, drift, supersedes, contracts) is admin-only —
    // shown on /model-editor, hidden on the public /model-registry (override: show-sources attr)
    this.showSources = this.hasAttribute('show-sources') || (typeof location !== 'undefined' && location.pathname.startsWith('/model-editor'));
    // rev 4.7: deep link — restore the view from the query string (?view=card&source=core&table=buildings)
    // rev 4.32: on the /data-sources host route the initial view is 'source' (data servers);
    // deep link ?view=source&server=… opens one server directly
    if (typeof location !== 'undefined' && location.pathname.startsWith('/data-sources')) {
      const fromUrl = stateFromUrl(location.search);
      this._state = fromUrl.view === 'source' ? fromUrl : { view: 'source', source: null, table: null, server: null };
    } else if (typeof location !== 'undefined' && location.search) {
      this._state = stateFromUrl(location.search);
    }
    this.fetcher = this.fetcher || (typeof window !== 'undefined' && window.sibStore?.fetchAuthn) || null;
    this.i18n = createI18n(this.lang);
    this.api = createApi({ base: this.base, token: this.token, fetchImpl: this.fetcher });
    if (typeof window !== 'undefined' && !this._popstateWired) {
      this._popstateWired = true;
      window.addEventListener('popstate', () => { this._state = stateFromUrl(location.search); this.render(); });
    }
    this.render();
  }

  // internal navigation: children dispatch CustomEvent('navigate', { detail: { view, source?, table? } })
  onNavigate = (e) => {
    e.stopPropagation();
    this._state = nextView(this._state, e.detail);
    // rev 4.7: mirror the state in the query string (host route unchanged) → bookmarkable, F5-safe
    if (typeof history !== 'undefined' && typeof location !== 'undefined') {
      history.pushState(this._state, '', urlFor(this._state, location.pathname));
    }
    this.render();
  };

  render() {
    this.innerHTML = '';
    const h1 = document.createElement('h1');
    // rev 4.9: page title follows the host route — public registry vs admin editor
    // rev 4.32: /data-sources → data sources title
    const isRegistry = typeof location !== 'undefined' && location.pathname.startsWith('/model-registry');
    const isDataSources = typeof location !== 'undefined' && location.pathname.startsWith('/data-sources');
    h1.textContent = this.i18n.t(isDataSources ? 'app.title.sources' : isRegistry ? 'app.title.registry' : 'app.title');
    this.appendChild(h1);
    const tag = VIEW_TAG[this._state.view];
    const el = document.createElement(tag);
    el.api = this.api;
    el.i18n = this.i18n;
    el.apiBase = this.base;
    if (this._state.source) el.source = this._state.source;
    if (this._state.table) el.table = this._state.table;
    if (this._state.server) el.server = this._state.server;
    if (tag === 'gallery-view') el.showSources = this.showSources;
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
