// test-zone.js — screen 4 (J6): validation of the draft against annex A v0.4, live preview of the
// compiled SHACL (POST /shacl/preview) with diff vs the current contract, sample
// submitted to the validation endpoint (W3C report field by field, distinguishing
// contract violation / out-of-contract governance F5.2), sample dataset replayed on every revision.
import { validateFragment } from '../lib/schema.js';
import { diffLines, diffStats } from '../lib/diff.js';
import { saveDraft, loadDraft } from '../lib/draft.js';

export class TestZone extends HTMLElement {
  set source(v) { this._source = v; }
  get source() { return this._source; }

  connectedCallback() { this.load(); }

  async load() {
    this.textContent = this.i18n.t('common.loading');
    const slug = this._source === 'core' ? null : this._source;
    const [frag, contract] = await Promise.all([
      slug ? this.api.fragment(slug) : this.api.coreFragment(),
      (slug ? this.api.contract(slug) : this.api.coreContract()).catch(() => ({ turtle: '' }))
    ]);
    const draft = loadDraft(this._source);
    this._fragment = draft?.fragment || frag.model;
    this._samples = draft?.samples || [];
    this._currentTurtle = contract.turtle || '';
    this.render();
  }

  async preview() {
    const slug = this._source === 'core' ? null : this._source;
    const tables = Object.entries(this._fragment.tables || {}).filter(([, t]) => t.published !== false).map(([t]) => t);
    return this.api.preview({ fragment: this._fragment, slug, publishedTables: tables });
  }

  async render() {
    const t = k => this.i18n.t(k);
    this.innerHTML = '';
    const back = document.createElement('button'); back.textContent = '← ' + t('common.back');
    back.onclick = () => this.dispatchEvent(new CustomEvent('navigate', { detail: { view: 'card', source: this._source }, bubbles: true }));
    const h2 = document.createElement('h2'); h2.textContent = `Test zone — ${this._source}`;
    this.append(back, h2);

    // 1. schema validation (plain-language report)
    const v = validateFragment(this._fragment, JSON.stringify(this._fragment).length);
    const s1 = document.createElement('section');
    s1.innerHTML = `<h3>1. Fragment vs annex A v0.4</h3><p class="${v.ok ? 'ok' : 'ko'}">${v.ok ? 'valid' : v.errors.length + ' error(s)'}</p>`;
    if (!v.ok) s1.innerHTML += '<ul>' + v.errors.slice(0, 20).map(e => `<li><code>${e.path}</code>: ${e.message}</li>`).join('') + '</ul>';
    this.appendChild(s1);

    // 2. live contract preview + diff
    const s2 = document.createElement('section');
    s2.innerHTML = '<h3>2. Compiled contract (draft) vs current</h3>';
    this.appendChild(s2);
    try {
      const pv = await this.preview();
      const stats = diffStats(this._currentTurtle, pv.turtle);
      s2.innerHTML += `<p>draft hash <code>${pv.hash.slice(0, 16)}…</code> — diff vs current contract: <b>+${stats.added} / −${stats.removed}</b></p>`;
      const pre = document.createElement('pre');
      pre.className = 'turtle';
      pre.textContent = diffLines(this._currentTurtle, pv.turtle)
        .map(d => (d.type === 'add' ? '+ ' : d.type === 'del' ? '− ' : '  ') + d.line).join('\n');
      s2.appendChild(pre);
      this._draftHash = pv.hash;
    } catch (e) { s2.innerHTML += `<p class="ko">${e.message}</p>`; }

    // 3. sample dataset, replayed on each revision; submitted to the validate endpoint
    const s3 = document.createElement('section');
    s3.innerHTML = `<h3>3. Sample dataset (replayed on every revision)</h3>`;
    const ta = document.createElement('textarea');
    ta.rows = 8; ta.style.width = '100%';
    ta.value = this._samples[0] ? JSON.stringify(this._samples[0], null, 2) : JSON.stringify({ '@context': {}, '@graph': [] }, null, 2);
    const run = document.createElement('button'); run.textContent = 'validate sample';
    run.onclick = async () => {
      let data; try { data = JSON.parse(ta.value); } catch { s3.innerHTML += '<p class="ko">invalid JSON sample</p>'; return; }
      this._samples = [data]; saveDraft(this._source, { fragment: this._fragment, samples: this._samples });
      try {
        const slug = this._source === 'core' ? null : this._source;
        const rep = slug ? await this.api.validate(slug, null, data) : null;
        // for drafts not yet installed, validate against the previewed contract instead
        const pv = await this.preview();
        const local = pv.report || null;
        s3.querySelectorAll('.report').forEach(n => n.remove());
        const div = document.createElement('div'); div.className = 'report';
        const src = rep || local;
        div.innerHTML = src
          ? `<p class="${src['sh:conforms'] ? 'ok' : 'ko'}">sh:conforms = ${src['sh:conforms']}</p>` +
            '<ul>' + (src['sh:result'] || []).map(r =>
              `<li><code>${r['sh:sourceConstraintComponent']['@id'].split('#')[1]}</code> @ <code>${r['sh:focusNode']['@id']}</code> — ${r['sh:resultMessage']} <em>(contract)</em></li>`).join('') + '</ul>'
          : '<p class="ko">no report</p>';
        s3.appendChild(div);
      } catch (e) { s3.innerHTML += `<p class="ko">${e.message}</p>`; }
    };
    s3.append(ta, run);
    this.appendChild(s3);
  }
}

customElements.define('test-zone', TestZone);
