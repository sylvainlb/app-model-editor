// source-card.js — one data server card in the 'sources' view (rev 4.32, rev 4.33).
// v1: the local pod (badge "local", URL = base of the component); manually-added or federated
// servers (E8/J19) render with the "federated" badge — same card format, no client change.
// rev 4.33: non-local cards carry a "Remove" button → CustomEvent('remove', { detail: { server } }).
// Click on the card → CustomEvent('open', { detail: { server } }, bubbles).

const STYLES = `
  source-card { display: block; position: relative; }
  .source-card { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; text-align: left;
    width: 100%; padding: 12px 14px; border: 1px solid #cbd5e1; border-radius: 10px; background: #fff;
    cursor: pointer; font: inherit; }
  .source-card:hover { border-color: #10b981; background: #ecfdf5; }
  .source-card .srv-name { font-weight: 600; font-size: 1rem; }
  .source-card .srv-url { color: #64748b; font-size: 0.8rem; word-break: break-all; }
  .source-card .badge { display: inline-block; padding: 2px 10px; border-radius: 999px; font-size: 0.75rem; font-weight: 600; }
  .source-card .badge.local { background: #d1fae5; color: #065f46; }
  .source-card .badge.federated { background: #e0e7ff; color: #3730a3; }
  .source-card .remove { position: absolute; top: 8px; right: 8px; border: 1px solid #fecaca; background: #fff;
    color: #991b1b; border-radius: 8px; padding: 2px 8px; cursor: pointer; font-size: 0.72rem; font-weight: 600; }
  .source-card .remove:hover { background: #fef2f2; }
`;

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export class SourceCard extends HTMLElement {
  connectedCallback() {
    if (!document.getElementById('source-card-styles')) {
      const st = document.createElement('style');
      st.id = 'source-card-styles';
      st.textContent = STYLES;
      document.head.appendChild(st);
    }
    this.render();
  }

  set server(v) { this._server = v; if (this.isConnected) this.render(); }
  get server() { return this._server; }

  render() {
    const t = (k) => (this.i18n ? this.i18n.t(k) : k);
    const s = this._server || {};
    this.innerHTML = '';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'source-card';
    const badge = s.local ? t('sources.server.local') : t('sources.server.federated');
    btn.innerHTML = `
      <span class="srv-name">${escapeHtml(s.name || s.id || '')}</span>
      <span class="srv-url">${t('sources.server.url')} <code>${escapeHtml(s.url || '')}</code></span>
      <span class="badge ${s.local ? 'local' : 'federated'}">${escapeHtml(badge)}</span>`;
    btn.onclick = () => this.dispatchEvent(new CustomEvent('open', { detail: { server: s.id }, bubbles: true }));
    this.appendChild(btn);
    // rev 4.33: manual removal only for non-local servers (the local pod and the future E8
    // federated entries are not removable from here)
    if (!s.local) {
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'remove';
      rm.textContent = t('sources.remove');
      rm.onclick = (e) => {
        e.stopPropagation();
        this.dispatchEvent(new CustomEvent('remove', { detail: { server: s.id }, bubbles: true }));
      };
      this.appendChild(rm);
    }
  }
}

customElements.define('source-card', SourceCard);
