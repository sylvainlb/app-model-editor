// gallery-view.js — écran 1 (galerie, J5): sources from GET /shapes/ (F3.6), semantic coverage
// computed from each fragment (GET /apps/<slug>/fragment, GET /fragment — F3.5), contract
// availability from the index. Filters: slug, state, unannotated fields. "replaced" state from
// supersedes (R1.6, C13).
import { coverage, supersededSlugs, stateLabel } from '../lib/profile.js';

export class GalleryView extends HTMLElement {
  connectedCallback() { this.load(); }

  async load() {
    this.textContent = this.i18n.t('common.loading');
    try {
      const idx = await this.api.index();
      const sources = idx.sources || [];
      // coverage needs the fragment of each source — small N, fetched in parallel
      await Promise.all(sources.map(async s => {
        try {
          const f = s.kind === 'core' ? await this.api.coreFragment() : await this.api.fragment(s.slug);
          s._coverage = coverage(f.model || {});
          s._tables = Object.keys((f.model || {}).tables || {}).length;
        } catch { s._coverage = null; }
      }));
      this._sources = sources;
      this._replaced = supersededSlugs(sources);
      this.render();
    } catch (e) {
      this.textContent = `${this.i18n.t('common.error')}: ${e.message}`;
    }
  }

  render() {
    const t = k => this.i18n.t(k);
    const filters = document.createElement('div');
    filters.className = 'filters';
    filters.innerHTML = `
      <input id="f-slug" placeholder="${t('gallery.filter.slug')}">
      <select id="f-state">
        <option value="">${t('gallery.filter.state')}</option>
        ${['installed', 'drift', 'revoked', 'replaced'].map(s => `<option value="${s}">${t('state.' + s)}</option>`).join('')}
      </select>
      <label><input type="checkbox" id="f-unannotated"> ${t('gallery.filter.unannotated')}</label>`;
    const table = document.createElement('table');
    table.innerHTML = `<thead><tr>
      <th>${t('gallery.col.source')}</th><th>${t('gallery.col.version')}</th><th>${t('gallery.col.state')}</th>
      <th>${t('gallery.col.tables')}</th><th>${t('gallery.col.coverage')}</th><th>${t('gallery.col.contract')}</th><th></th>
    </tr></thead><tbody></tbody>`;
    const tbody = table.querySelector('tbody');
    const slugQ = filters.querySelector('#f-slug').value.toLowerCase();
    const stateQ = filters.querySelector('#f-state').value;
    const unannQ = filters.querySelector('#f-unannotated').checked;
    for (const s of this._sources) {
      const label = stateLabel(s, this._replaced);
      if (slugQ && !(s.slug || 'core').includes(slugQ)) continue;
      if (stateQ && label !== stateQ) continue;
      if (unannQ && s._coverage && s._coverage.ratio >= 1) continue;
      const tr = document.createElement('tr');
      const cov = s._coverage ? Math.round(s._coverage.ratio * 100) + '%' : '—';
      tr.innerHTML = `
        <td>${s.kind === 'core' ? t('state.core') : s.slug}</td>
        <td>${s.version || '—'}</td>
        <td><span class="badge state-${label}">${t('state.' + label)}</span></td>
        <td>${s._tables ?? '—'}</td>
        <td>${cov}</td>
        <td>${s.contractUri ? t('contract.available') : t('contract.none')}</td>
        <td><button data-nav data-source="${s.kind === 'core' ? 'core' : s.slug}">${t('gallery.action.view')}</button></td>`;
      tbody.appendChild(tr);
    }
    this.innerHTML = '';
    const h2 = document.createElement('h2'); h2.textContent = t('gallery.title');
    this.append(h2, filters, table);
    table.querySelectorAll('[data-nav]').forEach(b => b.onclick = () =>
      this.dispatchEvent(new CustomEvent('navigate', { detail: { view: 'card', source: b.dataset.source }, bubbles: true })));
    filters.addEventListener('input', () => this.renderTableOnly());
  }

  renderTableOnly() { this.render(); }
}

customElements.define('gallery-view', GalleryView);
