// gallery-view.js — screen 1 (gallery, J5): sources from GET /shapes/ (F3.6), semantic coverage
// computed from each fragment (GET /apps/<slug>/fragment, GET /fragment — F3.5), contract
// availability from the index. Filters: slug, state, unannotated fields. "replaced" state from
// supersedes (R1.6, C13).
import { coverage, supersededSlugs, stateLabel } from '../lib/profile.js';

const STYLES = `
  .object-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; margin: 12px 0 24px; }
  .object-card { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; text-align: left;
    padding: 12px 14px; border: 1px solid #cbd5e1; border-radius: 10px; background: #fff; cursor: pointer; font: inherit; }
  .object-card:hover { border-color: #10b981; background: #ecfdf5; }
  .object-card.off { opacity: 0.65; }
  .object-card .obj-label { font-weight: 600; font-size: 1rem; }
  .object-card .obj-table { color: #64748b; font-size: 0.8rem; }
  .object-card .obj-meta { color: #475569; font-size: 0.85rem; }
  .badge { display: inline-block; padding: 2px 10px; border-radius: 999px; font-size: 0.75rem; font-weight: 600; }
  .badge.published { background: #d1fae5; color: #065f46; }
  .badge.not-published { background: #f1f5f9; color: #64748b; }
  .hint { color: #64748b; font-size: 0.88rem; max-width: 70ch; }
`;

export class GalleryView extends HTMLElement {
  connectedCallback() {
    if (!document.getElementById('gallery-view-styles')) {
      const st = document.createElement('style');
      st.id = 'gallery-view-styles';
      st.textContent = STYLES;
      document.head.appendChild(st);
    }
    this.load();
  }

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
    const lang = this.i18n.locale || 'en';
    const pick = (labelMap) => (labelMap && (labelMap[lang] || labelMap.en || Object.values(labelMap)[0])) || '';
    const slugQ = (this.querySelector('#f-slug')?.value || '').toLowerCase();
    const stateQ = this.querySelector('#f-state')?.value || '';
    const unannQ = this.querySelector('#f-unannotated')?.checked || false;

    this.innerHTML = '';

    // --- Section 1 : object types the apps can manipulate (published LDP containers) ---
    const h2 = document.createElement('h2'); h2.textContent = t('gallery.objects.title');
    const hint = document.createElement('p'); hint.className = 'hint'; hint.textContent = t('gallery.objects.hint');
    this.append(h2, hint);
    const objects = this._sources
      .filter(s => s.state !== 'revoked')
      .flatMap(s => (s.tables || []).map(tb => ({ ...tb, _source: s })))
      .filter(o => !slugQ || (o._source.slug || 'core').includes(slugQ) || (o.table || '').includes(slugQ));
    const grid = document.createElement('div'); grid.className = 'object-grid';
    if (!objects.length) {
      const p = document.createElement('p'); p.className = 'hint'; p.textContent = t('gallery.objects.empty');
      this.append(p);
    }
    for (const o of objects) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'object-card' + (o.published ? '' : ' off');
      const srcName = o._source.kind === 'core' ? t('state.core') : o._source.slug;
      card.innerHTML = `
        <span class="obj-label">${pick(o.label) || o.table}</span>
        <span class="obj-table">${t('gallery.objects.table')} <code>${o.table}</code></span>
        <span class="obj-meta">${o.count} ${t('gallery.objects.fields')} · ${srcName}</span>
        <span class="badge ${o.published ? 'published' : 'not-published'}">${o.published ? t('gallery.objects.published') : t('gallery.objects.notPublished')}</span>`;
      card.onclick = () => this.dispatchEvent(new CustomEvent('navigate', {
        detail: { view: 'card', source: o._source.kind === 'core' ? 'core' : o._source.slug }, bubbles: true }));
      grid.appendChild(card);
    }
    this.append(grid);

    // --- Section 2 : model sources (core + packages, all states) — admin-oriented ---
    const h3 = document.createElement('h2'); h3.textContent = t('gallery.sources.title');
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
    const stateRank = { installed: 0, drift: 1, replaced: 2, revoked: 3 };
    const rows = [...this._sources].sort((a, b) => (stateRank[stateLabel(a, this._replaced)] ?? 9) - (stateRank[stateLabel(b, this._replaced)] ?? 9));
    for (const s of rows) {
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
    this.append(h3, filters, table);
    table.querySelectorAll('[data-nav]').forEach(b => b.onclick = () =>
      this.dispatchEvent(new CustomEvent('navigate', { detail: { view: 'card', source: b.dataset.source }, bubbles: true })));
    filters.addEventListener('input', () => this.render());
  }
}

customElements.define('gallery-view', GalleryView);
