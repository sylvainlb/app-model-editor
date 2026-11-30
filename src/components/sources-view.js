// sources-view.js — screen 0, rev 4.32 + rev 4.33: "Data sources" (host route /data-sources).
// Two levels: the LIST of data servers (the local pod + manually-added servers, rev 4.33,
// localStorage; the federated target E8/J19 will add remote entries in the same format) → the
// DETAIL of one server = its shapes: tables[] of GET /shapes/ (local) or GET <url>/shapes/
// (remote, CORS v1.5) aggregated over all model sources, badge d'origine core/package,
// published/not-published, internal folded (rev 4.5), the caller's rights read/write (v1.4)
// and — local server only — a link to the registry sheet (/model-registry?view=card&…, rev 4.7).
// Deep link: ?view=source&server=<id> opens the detail directly (prop `server`).
import './source-card.js';
import { serversFromBase, loadExtraSources, addSource, removeSource } from '../lib/servers.js';

const STYLES = `
  .server-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; margin: 12px 0 24px; }
  .hint { color: #64748b; font-size: 0.88rem; max-width: 70ch; }
  .back { border: 1px solid #cbd5e1; background: #fff; border-radius: 8px; padding: 6px 12px; cursor: pointer;
    font-size: .88rem; margin-bottom: 10px; }
  .back:hover { border-color: #10b981; background: #ecfdf5; color: #065f46; }
  .object-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; margin: 12px 0 24px; }
  .shape-card { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; text-align: left;
    padding: 12px 14px; border: 1px solid #cbd5e1; border-radius: 10px; background: #fff; font: inherit; }
  .shape-card .obj-label { font-weight: 600; font-size: 1rem; }
  .shape-card .obj-table { color: #64748b; font-size: 0.8rem; }
  .shape-card .obj-meta { color: #475569; font-size: 0.85rem; }
  .badge { display: inline-block; padding: 2px 10px; border-radius: 999px; font-size: 0.75rem; font-weight: 600; }
  .badge.published { background: #d1fae5; color: #065f46; }
  .badge.not-published { background: #f1f5f9; color: #64748b; }
  .badge.internal { background: #fef3c7; color: #92400e; }
  .rights { display: inline-flex; gap: 6px; align-items: center; font-size: 0.8rem; color: #475569; }
  .badge.right.ok { background: #d1fae5; color: #065f46; }
  .badge.right.ko { background: #f1f5f9; color: #94a3b8; }
  .registry-link { font-size: 0.85rem; color: #047857; }
  details.internal-section { margin-top: 8px; }
  details.internal-section summary { cursor: pointer; color: #64748b; font-size: 0.88rem; }
  .object-grid.dim { opacity: 0.7; }
  /* rev 4.33: "add a data source" — button at the bottom, form revealed on click (rev 4.29 pattern) */
  .add-source { margin: 4px 0 24px; }
  .add-source > button { border: 1px solid #059669; background: #ecfdf5; color: #065f46; border-radius: 8px;
    padding: 7px 14px; cursor: pointer; font-size: .88rem; font-weight: 600; }
  .add-form { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 10px;
    border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px 14px; background: #f8fafc; }
  .add-form input[type=text] { border: 1px solid #cbd5e1; border-radius: 8px; padding: 7px 10px; font-size: .88rem; }
  .add-form input[name=name] { width: 180px; }
  .add-form input[name=url] { width: 280px; }
  .add-form button[type=submit] { border: 1px solid #059669; background: #ecfdf5; color: #065f46; border-radius: 8px;
    padding: 7px 14px; cursor: pointer; font-size: .88rem; font-weight: 600; }
  .add-form button[type=button] { border: 1px solid #cbd5e1; background: #fff; border-radius: 8px; padding: 7px 14px; cursor: pointer; font-size: .88rem; }
  .add-form .err { color: #991b1b; font-size: .8rem; width: 100%; }
  .remote-state { border: 1px dashed #cbd5e1; border-radius: 10px; padding: 12px 14px; color: #475569;
    font-size: .9rem; margin: 12px 0 24px; background: #f8fafc; }
`;

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export class SourcesView extends HTMLElement {
  connectedCallback() {
    if (!document.getElementById('sources-view-styles')) {
      const st = document.createElement('style');
      st.id = 'sources-view-styles';
      st.textContent = STYLES;
      document.head.appendChild(st);
    }
    this.load();
  }

  async load() {
    this.textContent = this.i18n.t('common.loading');
    try {
      const idx = await this.api.index();
      this._sources = idx.sources || [];
      this.render();
    } catch (e) {
      this.textContent = `${this.i18n.t('common.error')}: ${e.message}`;
    }
  }

  // local pod + manually-added servers (rev 4.33, localStorage)
  servers() {
    const base = this.apiBase || (typeof location !== 'undefined' ? location.origin + '/' : '');
    return serversFromBase(base, { extra: loadExtraSources() });
  }

  render() {
    this.innerHTML = '';
    this._showAdd = this._showAdd || false;
    const servers = this.servers();
    const wanted = this.server || null;
    const srv = wanted ? servers.find((s) => s.id === wanted) : null;
    if (wanted && !srv) return this.renderList(servers); // unknown server id → back to the list
    if (srv) this.renderDetail(srv);
    else this.renderList(servers);
  }

  renderList(servers) {
    const t = (k) => this.i18n.t(k);
    const h2 = document.createElement('h2'); h2.textContent = t('sources.title');
    const hint = document.createElement('p'); hint.className = 'hint'; hint.textContent = t('sources.hint');
    this.append(h2, hint);
    const grid = document.createElement('div'); grid.className = 'server-grid';
    for (const s of servers) {
      const card = document.createElement('source-card');
      card.i18n = this.i18n;
      card.server = s;
      card.addEventListener('open', (e) => {
        e.stopPropagation();
        this.dispatchEvent(new CustomEvent('navigate', {
          detail: { view: 'source', server: e.detail.server }, bubbles: true
        }));
      });
      card.addEventListener('remove', (e) => {
        e.stopPropagation();
        removeSource(this.servers(), e.detail.server);
        if (this.server === e.detail.server) {
          this.dispatchEvent(new CustomEvent('navigate', { detail: { view: 'source', server: null }, bubbles: true }));
        } else {
          this.render(); // re-reads the persisted list
        }
      });
      grid.appendChild(card);
    }
    this.append(grid);
    this.renderAddForm(servers);
  }

  // rev 4.33 — "+ Add a data source": button at the bottom, form revealed on click (rev 4.29
  // pattern); the form stays open after a successful add (the user chains entries).
  renderAddForm(servers) {
    const t = (k) => this.i18n.t(k);
    const wrap = document.createElement('div'); wrap.className = 'add-source';
    const btn = document.createElement('button');
    btn.type = 'button'; btn.textContent = '+ ' + t('sources.add');
    wrap.appendChild(btn);
    if (this._showAdd) {
      const form = document.createElement('form'); form.className = 'add-form';
      const nameIn = document.createElement('input');
      nameIn.type = 'text'; nameIn.name = 'name'; nameIn.placeholder = t('sources.add.namePh');
      const urlIn = document.createElement('input');
      urlIn.type = 'text'; urlIn.name = 'url'; urlIn.placeholder = t('sources.add.urlPh');
      const submit = document.createElement('button');
      submit.type = 'submit'; submit.textContent = t('sources.add.submit');
      const cancel = document.createElement('button');
      cancel.type = 'button'; cancel.dataset.cancel = '1'; cancel.textContent = t('sources.add.cancel');
      const err = document.createElement('span'); err.className = 'err';
      form.append(nameIn, urlIn, submit, cancel, err);
      wrap.appendChild(form);
      cancel.onclick = () => { this._showAdd = false; this.render(); };
      form.onsubmit = (e) => {
        e.preventDefault();
        err.textContent = '';
        const res = addSource(this.servers(), { name: nameIn.value, url: urlIn.value });
        if (!res.ok) {
          err.textContent = res.errors.map((c) => t('sources.add.error.' + c)).join(' · ');
          return;
        }
        this._showAdd = false;
        this.dispatchEvent(new CustomEvent('navigate', {
          detail: { view: 'source', server: res.source.id }, bubbles: true
        }));
      };
    } else {
      btn.onclick = () => { this._showAdd = true; this.render(); };
    }
    this.append(wrap);
  }

  renderDetail(srv) {
    const t = (k, vars) => this.i18n.t(k, vars);
    const back = document.createElement('button');
    back.type = 'button'; back.className = 'back'; back.textContent = t('sources.detail.back');
    back.onclick = () => this.dispatchEvent(new CustomEvent('navigate', {
      detail: { view: 'source', server: null }, bubbles: true
    }));
    const h2 = document.createElement('h2');
    h2.textContent = t('sources.detail.title', { server: srv.name });
    const hint = document.createElement('p'); hint.className = 'hint';
    hint.textContent = srv.local ? t('sources.detail.hint') : t('sources.detail.remoteHint');
    this.append(back, h2, hint);
    if (srv.local) return this.renderShapes(this.shapesOf(this._sources), srv);
    // rev 4.33: remote server → GET <url>/shapes/ (CORS read, api v1.5)
    const state = document.createElement('div'); state.className = 'remote-state';
    state.textContent = t('common.loading');
    this.append(state);
    this.api.remoteIndex(srv.url)
      .then((idx) => { this.renderShapes(this.shapesOf(idx.sources || []), srv); })
      .catch((e) => {
        state.textContent = (e && e.status === 401)
          ? t('sources.authRequired', { server: srv.name })
          : t('sources.unreachable', { server: srv.name, url: srv.url });
      });
  }

  // shapes of a server = tables[] of its /shapes/ index, aggregated over all model sources
  shapesOf(sources) {
    return (sources || [])
      .filter((s) => s.state !== 'revoked')
      .flatMap((s) => (s.tables || []).map((tb) => ({ ...tb, _source: s })));
  }

  renderShapes(shapes, srv) {
    const t = (k) => this.i18n.t(k);
    const lang = this.i18n.locale || 'en';
    const pick = (labelMap) => (labelMap && (labelMap[lang] || labelMap.en || Object.values(labelMap)[0])) || '';
    // remove a previous shapes block / remote-state if re-rendered
    for (const el of this.querySelectorAll('.object-grid, .internal-section, .remote-state, .shapes-hint')) el.remove();
    const hint2 = document.createElement('p'); hint2.className = 'hint shapes-hint';
    hint2.textContent = t('sources.detail.shapesHint');
    const grid = document.createElement('div'); grid.className = 'object-grid';
    const mainShapes = shapes.filter((o) => !o.internal);
    const internalShapes = shapes.filter((o) => o.internal);
    if (!mainShapes.length) {
      const p = document.createElement('p'); p.className = 'hint'; p.textContent = t('sources.empty');
      this.append(p);
    }
    for (const o of mainShapes) grid.appendChild(this.shapeCard(o, pick, srv));
    this.append(hint2, grid);
    if (internalShapes.length) {
      const det = document.createElement('details'); det.className = 'internal-section';
      const sum = document.createElement('summary'); sum.textContent = t('sources.internalTitle');
      const grid2 = document.createElement('div'); grid2.className = 'object-grid dim';
      for (const o of internalShapes) grid2.appendChild(this.shapeCard(o, pick, srv));
      det.append(sum, grid2);
      this.append(det);
    }
  }

  shapeCard(o, pick, srv) {
    const t = (k) => this.i18n.t(k);
    const origin = o._source.kind === 'core' ? t('state.core') : o._source.slug;
    const card = document.createElement('div');
    card.className = 'shape-card';
    const rights = o.rights
      ? `<span class="rights">${escapeHtml(t('sources.rights'))}
           <span class="badge right read ${o.rights.read ? 'ok' : 'ko'}">${escapeHtml(t('sources.rights.read'))}</span>
           <span class="badge right write ${o.rights.write ? 'ok' : 'ko'}">${escapeHtml(t('sources.rights.write'))}</span>
         </span>`
      : '';
    // registry sheet link: local server only (the sheet reads the LOCAL registry, rev 4.33 §5)
    const link = srv && srv.local
      ? `<a class="registry-link" href="/model-registry?view=card&source=${encodeURIComponent(o._source.kind === 'core' ? 'core' : o._source.slug)}&table=${encodeURIComponent(o.table)}">${escapeHtml(t('sources.shape.registry'))}</a>`
      : '';
    card.innerHTML = `
      <span class="obj-label">${escapeHtml(pick(o.label) || o.table)}</span>
      <span class="obj-table">${escapeHtml(t('gallery.objects.table'))} <code>${escapeHtml(o.table)}</code></span>
      <span class="obj-meta">${o.count} ${escapeHtml(t('gallery.objects.fields'))} · ${escapeHtml(t('sources.shape.origin'))}: ${escapeHtml(origin)}</span>
      <span>
        <span class="badge ${o.published ? 'published' : 'not-published'}">${o.published ? escapeHtml(t('gallery.objects.published')) : escapeHtml(t('gallery.objects.notPublished'))}</span>
        ${o.internal ? `<span class="badge internal">${escapeHtml(t('gallery.objects.internal'))}</span>` : ''}
      </span>
      ${rights}
      ${link}`;
    return card;
  }
}

customElements.define('sources-view', SourcesView);
