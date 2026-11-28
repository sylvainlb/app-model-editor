// test-zone.js — screen 4 (J6), rev 4.19: rewritten in business-friendly UX, same pattern as
// screen 3 (profile-editor): two columns — main left (the checks), sidebar right (what is this
// page, test status, continue). Rev 4.19 fixes: the draft is normalized (normalizeForEdit) and
// validated with the source dialect (core vs e11) — the core model no longer shows 76 false
// errors; the raw Turtle diff moves into a fold; the W3C report is rendered in plain language.
// Logic unchanged: POST /shacl/preview (contract diff vs current), sample dataset replayed on
// every revision, report distinguishes contract violations (F5.2).
import { validateFragment } from '../lib/schema.js';
import { diffLines, diffStats } from '../lib/diff.js';
import { normalizeForEdit } from '../lib/fiche.js';
import { sampleForTable, sampleTableName } from '../lib/sample.js'; // rev 4.22: pre-filled valid sample
import { saveDraft, loadDraft } from '../lib/draft.js';

const STYLES = `
  .tz-wrap { max-width: 1060px; margin: 0; padding: 4px 10px 30px; font-size: .92rem; }
  .tz-wrap { container-type: inline-size; } /* rev 4.20: breakpoint on the COMPONENT width, not the viewport (the host has its own nav) */
  .tz-layout { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: 22px; align-items: start; }
  .tz-side { border-left: 1px solid #e2e8f0; padding-left: 18px; display: flex; flex-direction: column; gap: 10px; position: sticky; top: 8px; }
  .tz-group { margin-bottom: 14px; }
  .tz-group > .tz-gtitle { font-size: .72rem; font-weight: 600; text-transform: uppercase; letter-spacing: .05em; color: #64748b; margin: 0 0 6px; }
  .tz-intro { color: #475569; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 14px; margin: 0; }
  .tz-check { border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 14px; margin-bottom: 10px; }
  .tz-check h3 { margin: 0 0 6px; font-size: .95rem; }
  .tz-ok { color: #065f46; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 8px; padding: 6px 10px; font-size: .85rem; }
  .tz-ko { color: #991b1b; background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 6px 10px; font-size: .85rem; }
  .tz-note { color: #64748b; font-size: .8rem; }
  .tz-errors { color: #991b1b; font-size: .8rem; margin: 6px 0 0; padding-left: 18px; }
  details.tz-fold { margin-top: 8px; color: #64748b; font-size: .85rem; }
  details.tz-fold summary { cursor: pointer; }
  pre.tz-turtle { background: #0f172a; color: #e2e8f0; border-radius: 8px; padding: 10px; font-size: .72rem; overflow: auto; max-height: 320px; }
  textarea.tz-sample { width: 100%; box-sizing: border-box; font-family: ui-monospace, monospace; font-size: .8rem; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px; }
  .tz-nav { display: flex; gap: 10px; margin-top: 16px; }
  .tz-nav button, .tz-run { border: 1px solid #cbd5e1; background: #fff; border-radius: 8px; padding: 7px 14px; cursor: pointer; font-size: .85rem; }
  .tz-nav button.primary, .tz-run { background: #0f172a; color: #fff; border-color: #0f172a; }
  .tz-report ul { margin: 6px 0 0; padding-left: 18px; font-size: .82rem; }
  @container (max-width: 880px) { .tz-layout { grid-template-columns: 1fr; } .tz-side { order: -1; border-left: 0; padding-left: 0; position: static; border-bottom: 1px solid #e2e8f0; padding-bottom: 12px; } } /* rev 4.20: when stacked, the sidebar (what is this page / mode / status) goes ABOVE the content, not below */
`;

export class TestZone extends HTMLElement {
  set source(v) { this._source = v; }
  get source() { return this._source; }
  set table(v) { this._table = v; }
  get table() { return this._table; }

  connectedCallback() {
    if (!this._style) { const s = document.createElement('style'); s.textContent = STYLES; this._style = s; this.appendChild(s); }
    this.load();
  }

  async load() {
    this._clear();
    const loading = document.createElement('p'); loading.textContent = this.i18n.t('common.loading'); this.appendChild(loading);
    const slug = this._source === 'core' ? null : this._source;
    const [frag, contract] = await Promise.all([
      slug ? this.api.fragment(slug) : this.api.coreFragment(),
      (slug ? this.api.contract(slug) : this.api.coreContract()).catch(() => ({ turtle: '' }))
    ]);
    const draft = loadDraft(this._source);
    // rev 4.19: normalize like screen 3 — the core model.json must not produce false errors here
    this._fragment = normalizeForEdit(draft?.fragment || frag.model);
    this._samples = draft?.samples || [];
    this._currentTurtle = contract.turtle || '';
    this._clear();
    this.render();
  }

  _clear() { for (const n of [...this.childNodes]) if (n !== this._style) n.remove(); }

  async preview(data) {
    const slug = this._source === 'core' ? null : this._source;
    const tables = Object.entries(this._fragment.tables || {}).filter(([, t]) => t.published !== false).map(([t]) => t);
    return this.api.preview({ fragment: this._fragment, slug, publishedTables: tables, ...(data ? { data } : {}) });
  }

  async render() {
    const t = (k, vars) => this.i18n.t(k, vars);
    this._clear();
    const wrap = document.createElement('div'); wrap.className = 'tz-wrap';
    const back = document.createElement('button'); back.textContent = '← ' + t('test.nav.back');
    back.onclick = () => this.dispatchEvent(new CustomEvent('navigate', { detail: { view: 'card', source: this._source, table: this._table }, bubbles: true }));
    const h2 = document.createElement('h2'); h2.textContent = t('test.title', { source: this._source === 'core' ? t('state.core') : this._source });

    const layout = document.createElement('div'); layout.className = 'tz-layout';
    const main = document.createElement('div');
    const side = document.createElement('aside'); side.className = 'tz-side';

    // ---- sidebar: about + status + continue ----
    const gAbout = document.createElement('div'); gAbout.className = 'tz-group';
    const tAbout = document.createElement('p'); tAbout.className = 'tz-gtitle'; tAbout.textContent = t('test.side.about');
    const intro = document.createElement('p'); intro.className = 'tz-intro'; intro.textContent = t('test.intro');
    gAbout.append(tAbout, intro);
    const gStatus = document.createElement('div'); gStatus.className = 'tz-group';
    const tStatus = document.createElement('p'); tStatus.className = 'tz-gtitle'; tStatus.textContent = t('test.side.status');
    const status = document.createElement('p'); status.className = 'tz-note'; status.id = 'tz-status';
    gStatus.append(tStatus, status);
    const gNav = document.createElement('div'); gNav.className = 'tz-group';
    const bPub = document.createElement('button'); bPub.className = 'primary'; bPub.textContent = t('test.nav.publish');
    bPub.onclick = () => this.dispatchEvent(new CustomEvent('navigate', { detail: { view: 'publish', source: this._source, table: this._table }, bubbles: true }));
    gNav.appendChild(bPub);
    side.append(gAbout, gStatus, gNav);

    layout.append(main, side);
    wrap.append(back, h2, layout);
    this.appendChild(wrap);

    // ---- check 1: is the draft valid? (dialect-aware, rev 4.19) ----
    const dialect = this._source === 'core' ? 'core' : 'e11';
    const v = validateFragment(this._fragment, JSON.stringify(this._fragment).length, dialect);
    const c1 = document.createElement('div'); c1.className = 'tz-check';
    const h1 = document.createElement('h3'); h1.textContent = t('test.check.schema');
    const p1 = document.createElement('p'); p1.className = v.ok ? 'tz-ok' : 'tz-ko';
    p1.textContent = v.ok ? t('test.check.schema.ok') : t('test.check.schema.ko', { n: v.errors.length });
    c1.append(h1, p1);
    if (!v.ok) {
      const ul = document.createElement('ul'); ul.className = 'tz-errors';
      for (const e of v.errors.slice(0, 20)) { const li = document.createElement('li'); li.textContent = `${e.path}: ${e.message}`; ul.appendChild(li); }
      c1.appendChild(ul);
    }
    main.appendChild(c1);

    // ---- check 2: does the published contract change? (diff in a fold, rev 4.19) ----
    const c2 = document.createElement('div'); c2.className = 'tz-check';
    const h2c = document.createElement('h3'); h2c.textContent = t('test.check.contract');
    c2.appendChild(h2c);
    main.appendChild(c2);
    try {
      const pv = await this.preview();
      this._draftHash = pv.hash;
      const stats = diffStats(this._currentTurtle, pv.turtle);
      const p2 = document.createElement('p');
      if (stats.added === 0 && stats.removed === 0) {
        p2.className = 'tz-ok'; p2.textContent = t('test.check.contract.none');
      } else {
        p2.className = 'tz-note';
        p2.textContent = t('test.check.contract.some', { added: stats.added, removed: stats.removed });
      }
      c2.appendChild(p2);
      const det = document.createElement('details'); det.className = 'tz-fold';
      const sum = document.createElement('summary'); sum.textContent = t('test.check.contract.detail');
      const pre = document.createElement('pre'); pre.className = 'tz-turtle';
      pre.textContent = diffLines(this._currentTurtle, pv.turtle)
        .map(d => (d.type === 'add' ? '+ ' : d.type === 'del' ? '− ' : '  ') + d.line).join('\n');
      det.append(sum, pre);
      c2.appendChild(det);
    } catch (e) {
      const p = document.createElement('p'); p.className = 'tz-ko'; p.textContent = e.message; c2.appendChild(p);
    }

    // ---- check 3: sample dataset, replayed on every revision ----
    const c3 = document.createElement('div'); c3.className = 'tz-check';
    const h3c = document.createElement('h3'); h3c.textContent = t('test.check.sample');
    c3.appendChild(h3c);
    const ta = document.createElement('textarea'); ta.className = 'tz-sample'; ta.rows = 10;
    ta.placeholder = t('test.check.sample.ph');
    // rev 4.22: pre-fill with a VALID sample generated from the model — the user can test
    // immediately, then tweak the JSON to see failures
    const gen = this._samples[0] || sampleForTable(this._fragment, sampleTableName(this._fragment, this._table),
      { baseIri: this.apiBase || (typeof location !== 'undefined' ? location.origin + '/' : ''), slug: this._source === 'core' ? null : this._source });
    ta.value = JSON.stringify(gen, null, 2);
    const shint = document.createElement('p'); shint.className = 'tz-note'; shint.textContent = t('test.check.sample.hint');
    const run = document.createElement('button'); run.className = 'tz-run'; run.textContent = t('test.check.sample.run');
    run.onclick = async () => {
      let data;
      try { data = JSON.parse(ta.value); } catch { const p = document.createElement('p'); p.className = 'tz-ko'; p.textContent = t('test.check.sample.invalid'); c3.appendChild(p); return; }
      this._samples = [data]; saveDraft(this._source, { fragment: this._fragment, samples: this._samples });
      c3.querySelectorAll('.tz-report').forEach((n) => n.remove());
      const div = document.createElement('div'); div.className = 'tz-report';
      try {
        const pv = await this.preview(data); // validate the sample against the DRAFT contract
        const rep = pv.report || null;
        if (!rep) { div.innerHTML = `<p class="tz-ko">${t('test.check.sample.none')}</p>`; }
        else if (rep['sh:conforms']) { div.innerHTML = `<p class="tz-ok">${t('test.check.sample.ok')}</p>`; }
        else {
          const items = (rep['sh:result'] || []).map((r) => {
            const path = r['sh:resultPath']?.['@id']?.split('#')[1] || r['sh:focusNode']?.['@id'] || '';
            return `<li><b>${path}</b> — ${r['sh:resultMessage'] || ''}</li>`;
          }).join('');
          div.innerHTML = `<p class="tz-ko">${t('test.check.sample.ko')}</p><ul>${items}</ul>`;
        }
      } catch (e) { div.innerHTML = `<p class="tz-ko">${e.message}</p>`; }
      c3.appendChild(div);
      this._updateStatus();
    };
    c3.append(shint, ta, run);
    main.appendChild(c3);
    this._updateStatus();
  }

  _updateStatus() {
    const t = (k, vars) => this.i18n.t(k, vars);
    const el = this.querySelector('#tz-status');
    if (!el) return;
    const dialect = this._source === 'core' ? 'core' : 'e11';
    const v = validateFragment(this._fragment, undefined, dialect);
    el.textContent = v.ok ? t('test.status.ok') : t('test.status.ko', { n: v.errors.length });
    el.className = v.ok ? 'tz-ok' : 'tz-ko';
    el.style.padding = '6px 10px'; el.style.borderRadius = '8px';
  }
}

customElements.define('test-zone', TestZone);
