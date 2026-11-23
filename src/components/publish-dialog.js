// publish-dialog.js — écran 5 (J6): dialog de vérification (diff fragment, diff contrat compilé,
// rejou du jeu d'essai, choix MINEUR/MAJEUR) puis soumission au canal E11 (POST /admin/apps).
// E11 v1: pas d'upgrade de slug (409) → on publie un NOUVEAU package dont le fragment porte
// supersedes: "<slug>@<version>" (R1.6). Rien n'est envoyé sans confirmation explicite (R2.2).
import { validateFragment } from '../lib/schema.js';
import { diffFragment, diffStats } from '../lib/diff.js';
import { loadDraft, clearDraft } from '../lib/draft.js';

export class PublishDialog extends HTMLElement {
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
    this._base = frag.model;
    this._fragment = draft?.fragment || frag.model;
    this._samples = draft?.samples || [];
    this._currentTurtle = contract.turtle || '';
    this._currentVersion = frag.version || null;
    this._slug = slug;
    this.render();
  }

  bumpVersion(v, kind) {
    const m = String(v || '0.0.0').match(/^(\d+)\.(\d+)\.(\d+)$/);
    if (!m) return '1.0.0';
    const [a, b, c] = [ +m[1], +m[2], +m[3] ];
    return kind === 'MAJEUR' ? `${a + 1}.0.0` : kind === 'MINEUR' ? `${a}.${b + 1}.0` : `${a}.${b}.${c + 1}`;
  }

  async render() {
    const t = k => this.i18n.t(k);
    this.innerHTML = '';
    const h2 = document.createElement('h2'); h2.textContent = `Publish — ${this._source}`;
    this.appendChild(h2);

    const v = validateFragment(this._fragment);
    const fd = diffFragment(this._base, this._fragment);
    const fs = diffStats(JSON.stringify(this._base, null, 2), JSON.stringify(this._fragment, null, 2));

    const s = document.createElement('section');
    s.innerHTML = `
      <h3>Checks</h3>
      <p class="${v.ok ? 'ok' : 'ko'}">fragment vs annexe A v0.4: ${v.ok ? 'valid' : v.errors.length + ' error(s) — publication blocked'}</p>
      <p>fragment diff: +${fs.added} / −${fs.removed} lines</p>
      <p>game d'essai: ${this._samples.length} sample(s) will be replayed</p>
      <label>version bump: <select id="bump"><option>MINEUR</option><option>MAJEUR</option></select></label>
      <p>new package slug: <input id="newslug" value="${this._slug ? this._slug + '_v2' : 'new_app'}"></p>
      ${this._slug ? `<p>supersedes: <code>"${this._slug}@${this._currentVersion || '?'}"</code> (R1.6, dans le fragment)</p>` : ''}
      <button id="go" ${v.ok ? '' : 'disabled'}>Submit to POST /admin/apps (E11)</button>
      <div id="out"></div>`;
    this.appendChild(s);

    // contract diff (preview of the draft)
    try {
      const pv = await this.api.preview({ fragment: this._fragment, slug: this._slug, publishedTables: Object.keys(this._fragment.tables || {}) });
      const cs = diffStats(this._currentTurtle, pv.turtle);
      s.innerHTML = s.innerHTML.replace('<p>game', `<p>contract diff (draft vs current): +${cs.added} / −${cs.removed} lines, hash <code>${pv.hash.slice(0, 16)}…</code></p><p>game`);
    } catch (e) { /* preview optional */ }

    s.querySelector('#go').onclick = async () => {
      const out = s.querySelector('#out');
      // replay samples against the draft contract before submitting
      for (const sample of this._samples) {
        try { const pv = await this.api.preview({ fragment: this._fragment, slug: this._slug, data: sample });
          if (pv.report && !pv.report['sh:conforms']) { out.innerHTML = `<p class="ko">sample non-conforme — publication blocked</p>`; return; }
        } catch (e) { out.innerHTML = `<p class="ko">${e.message}</p>`; return; }
      }
      const fragment = { ...this._fragment };
      if (this._slug) fragment.supersedes = `${this._slug}@${this._currentVersion || '0.0.0'}`;
      const payload = {
        slug: s.querySelector('#newslug').value,
        version: this.bumpVersion(this._currentVersion, s.querySelector('#bump').value),
        model_fragment: fragment,
        meta: { title_i18n: { en: s.querySelector('#newslug').value } }
      };
      try {
        const res = await this.api.installPackage(payload);
        clearDraft(this._source);
        out.innerHTML = `<p class="ok">published: ${res.slug} (${res.state}) — contrat exposé sur /apps/${res.slug}/shapes</p>`;
      } catch (e) {
        out.innerHTML = `<p class="ko">${e.status} ${e.code}: ${e.message}</p>`;
      }
    };
  }
}

customElements.define('publish-dialog', PublishDialog);
