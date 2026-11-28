// publish-dialog.js — screen 5 (J6), rev 4.19: rewritten in business-friendly UX (same pattern as
// screens 3–4): main left = the recap and the form, sidebar right = what is this page + summary +
// actions. Plain language everywhere: no more raw "Submit to POST /admin/apps (E11)" / "supersedes".
// Logic unchanged: review (fragment diff, contract diff via /shacl/preview, sample replay), MINOR/MAJOR
// bump, submission to E11 POST /admin/apps; E11 v1 has no slug upgrade (409) so we publish a NEW package
// whose fragment carries supersedes "<slug>@<version>" (R1.6). Nothing sent without explicit click (R2.2).
// Rev 4.19 also: core source has no write channel in v1 → the screen explains it instead of offering
// a broken submit; draft normalized + dialect-aware validation (no false errors on core).
// rev 4.28: a NEW model (table not yet on the server) gets a REAL Publish button — it is sent to
// E11 POST /admin/apps as a new package, which creates the LDP container /apps/<slug>/<table>/ and
// publishes the contract. Package sources keep the supersedes flow.
// rev 4.29: EXISTING core tables get a REAL Publish button when the server exposes the hot channel
// POST /admin/model (feature-detect: any status ≠ 404): additive-only, admin-only, If-Match = hash
// from GET /fragment; 409 → "reload, modified meanwhile", 403 → "admin role required"; channel
// absent → previous fallback (note + download model.json).
// rev 4.23: the page states its PURPOSE up front ("publishing = your changes become the official
// contract"), and for the core model offers a concrete action — download the modified model JSON —
// instead of a missing button.
import { validateFragment } from '../lib/schema.js';
import { diffStats } from '../lib/diff.js';
import { normalizeForEdit } from '../lib/fiche.js';
import { loadDraft, clearDraft, saveDraft } from '../lib/draft.js';
import { corePublishErrorKey, corePublishBody } from '../lib/publish-core.js';

const STYLES = `
  .pb-wrap { max-width: 1060px; margin: 0; padding: 4px 10px 30px; font-size: .92rem; }
  .pb-wrap { container-type: inline-size; } /* rev 4.20: breakpoint on the COMPONENT width, not the viewport (the host has its own nav) */
  .pb-layout { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: 22px; align-items: start; }
  .pb-side { border-left: 1px solid #e2e8f0; padding-left: 18px; display: flex; flex-direction: column; gap: 10px; position: sticky; top: 8px; }
  .pb-group { margin-bottom: 14px; }
  .pb-group > .pb-gtitle { font-size: .72rem; font-weight: 600; text-transform: uppercase; letter-spacing: .05em; color: #64748b; margin: 0 0 6px; }
  .pb-intro { color: #475569; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 14px; margin: 0; }
  .pb-card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 14px; margin-bottom: 10px; }
  .pb-card h3 { margin: 0 0 6px; font-size: .95rem; }
  .pb-ok { color: #065f46; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 8px; padding: 6px 10px; font-size: .85rem; }
  .pb-ko { color: #991b1b; background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 6px 10px; font-size: .85rem; }
  .pb-note { color: #64748b; font-size: .8rem; }
  .pb-form label { display: flex; flex-direction: column; gap: 3px; font-size: .8rem; color: #475569; margin-bottom: 10px; }
  .pb-form select, .pb-form input[type=text] { border: 1px solid #cbd5e1; border-radius: 7px; padding: 5px 8px; font-size: .85rem; background: #fff; }
  .pb-form .radio { flex-direction: row; align-items: center; gap: 6px; font-size: .85rem; color: #0f172a; }
  .pb-nav { display: flex; gap: 10px; margin-top: 16px; }
  .pb-nav button, .pb-go { border: 1px solid #cbd5e1; background: #fff; border-radius: 8px; padding: 7px 14px; cursor: pointer; font-size: .85rem; }
  .pb-go { background: #0f172a; color: #fff; border-color: #0f172a; font-weight: 600; }
  .pb-go:disabled { opacity: .45; cursor: not-allowed; }
  @container (max-width: 880px) { .pb-layout { grid-template-columns: 1fr; } .pb-side { order: -1; border-left: 0; padding-left: 0; position: static; border-bottom: 1px solid #e2e8f0; padding-bottom: 12px; } } /* rev 4.20: when stacked, the sidebar (what is this page / mode / status) goes ABOVE the content, not below */
`;

export class PublishDialog extends HTMLElement {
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
    this._base = normalizeForEdit(frag.model);
    // rev 4.19: normalize the draft too — core must not show false errors here either
    this._fragment = normalizeForEdit(draft?.fragment || frag.model);
    this._samples = draft?.samples || [];
    this._currentTurtle = contract.turtle || '';
    this._currentVersion = frag.version || null;
    this._slug = slug;
    // rev 4.29: core branch — feature-detect of the hot channel POST /admin/model
    // (any status ≠ 404 = present). Absent → current fallback (download model.json).
    this._adminModelUp = slug ? false : await this.api.adminModelAvailable().catch(() => false);
    // rev 4.28: a core table that does NOT exist in the served model = a NEW model → real publish via E11
    this._isNewTable = !slug && !!this._table && !((this._base?.tables || {})[this._table]);
    this._clear();
    this.render();
  }

  _clear() { for (const n of [...this.childNodes]) if (n !== this._style) n.remove(); }

  bumpVersion(v, kind) {
    const m = String(v || '0.0.0').match(/^(\d+)\.(\d+)\.(\d+)$/);
    if (!m) return '1.0.0';
    const [a, b, c] = [+m[1], +m[2], +m[3]];
    return kind === 'MAJOR' ? `${a + 1}.0.0` : kind === 'MINOR' ? `${a}.${b + 1}.0` : `${a}.${b}.${c + 1}`;
  }

  async render() {
    const t = (k, vars) => this.i18n.t(k, vars);
    this._clear();
    const wrap = document.createElement('div'); wrap.className = 'pb-wrap';
    const back = document.createElement('button'); back.textContent = '← ' + t('pub.nav.back');
    back.onclick = () => this.dispatchEvent(new CustomEvent('navigate', { detail: { view: 'card', source: this._source, table: this._table }, bubbles: true }));
    const h2 = document.createElement('h2'); h2.textContent = t('pub.title', { source: this._source === 'core' ? t('state.core') : this._source });

    const layout = document.createElement('div'); layout.className = 'pb-layout';
    const main = document.createElement('div');
    const side = document.createElement('aside'); side.className = 'pb-side';

    // ---- sidebar: about + summary + nav ----
    const gAbout = document.createElement('div'); gAbout.className = 'pb-group';
    const tAbout = document.createElement('p'); tAbout.className = 'pb-gtitle'; tAbout.textContent = t('pub.side.about');
    const intro = document.createElement('p'); intro.className = 'pb-intro'; intro.textContent = t('pub.intro');
    gAbout.append(tAbout, intro);
    const gSum = document.createElement('div'); gSum.className = 'pb-group';
    const tSum = document.createElement('p'); tSum.className = 'pb-gtitle'; tSum.textContent = t('pub.side.summary');
    const sum = document.createElement('div'); sum.id = 'pb-summary';
    gSum.append(tSum, sum);
    const gNav = document.createElement('div'); gNav.className = 'pb-group';
    const bTest = document.createElement('button'); bTest.textContent = '← ' + t('pub.nav.test');
    bTest.onclick = () => this.dispatchEvent(new CustomEvent('navigate', { detail: { view: 'test', source: this._source, table: this._table }, bubbles: true }));
    gNav.appendChild(bTest);
    side.append(gAbout, gSum, gNav);

    // rev 4.23: state the purpose of the page in one sentence, above everything
    const purpose = document.createElement('p'); purpose.className = 'pb-note'; purpose.style.fontSize = '.95rem';
    purpose.textContent = t('pub.purpose');
    main.appendChild(purpose);

    layout.append(main, side);
    wrap.append(back, h2, layout);
    this.appendChild(wrap);

    // ---- recap card: checks in plain language ----
    const dialect = this._source === 'core' ? 'core' : 'e11';
    const v = validateFragment(this._fragment, JSON.stringify(this._fragment).length, dialect);
    const fs = diffStats(JSON.stringify(this._base, null, 2), JSON.stringify(this._fragment, null, 2));

    const c1 = document.createElement('div'); c1.className = 'pb-card';
    const h1 = document.createElement('h3'); h1.textContent = t('pub.checks');
    c1.appendChild(h1);
    const pSchema = document.createElement('p'); pSchema.className = v.ok ? 'pb-ok' : 'pb-ko';
    pSchema.textContent = v.ok ? t('pub.check.schema.ok') : t('pub.check.schema.ko', { n: v.errors.length });
    const pChanges = document.createElement('p'); pChanges.className = 'pb-note';
    pChanges.textContent = t('pub.check.changes', { n: fs.added + fs.removed });
    const pSamples = document.createElement('p'); pSamples.className = 'pb-note';
    pSamples.textContent = t('pub.check.samples', { n: this._samples.length });
    c1.append(pSchema, pChanges, pSamples);
    main.appendChild(c1);

    // contract diff line in the summary (sidebar)
    try {
      const pv = await this.api.preview({ fragment: this._fragment, slug: this._slug, publishedTables: Object.keys(this._fragment.tables || {}) });
      const cs = diffStats(this._currentTurtle, pv.turtle);
      const pC = document.createElement('p'); pC.className = 'pb-note';
      pC.textContent = t('pub.check.contract', { added: cs.added, removed: cs.removed });
      sum.appendChild(pC);
      this._draftHash = pv.hash;
    } catch { /* preview optional */ }
    sum.insertBefore(Object.assign(document.createElement('p'), { className: 'pb-note', textContent: pSchema.textContent }), sum.firstChild);

    // ---- form card ----
    const isCore = this._source === 'core';
    const c2 = document.createElement('div'); c2.className = 'pb-card pb-form';
    const h2f = document.createElement('h3'); h2f.textContent = t('pub.form');
    c2.appendChild(h2f);

    if (isCore && !this._isNewTable) {
      // rev 4.29: EXISTING core table — if the server exposes POST /admin/model (feature-detect,
      // any status ≠ 404), a real "Publish" button hot-applies the additive changes (admin only,
      // If-Match = hash read via GET /fragment). Channel absent → previous fallback: explain +
      // download the modified model.json for the server config.
      const out = document.createElement('div'); out.id = 'out';
      const dl = document.createElement('button'); dl.textContent = '⬇ ' + t('pub.core.download');
      dl.onclick = () => {
        const blob = new Blob([JSON.stringify(this._fragment, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'model.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      };
      if (this._adminModelUp) {
        const note = document.createElement('p'); note.className = 'pb-note'; note.textContent = t('pub.core.channel');
        const go = document.createElement('button'); go.className = 'pb-go'; go.id = 'go';
        go.textContent = t('pub.submit');
        go.disabled = !v.ok;
        go.onclick = async () => {
          out.innerHTML = '';
          try {
            // fresh hash right before sending (If-Match precondition)
            const frag = await this.api.coreFragment();
            const res = await this.api.publishCoreModel({ hash: frag.fragmentHash, ...corePublishBody(this._fragment) });
            out.innerHTML = `<p class="pb-ok">${t('pub.core.ok', { hash: String(res.hash || '').slice(0, 12) })}</p>`;
          } catch (e) {
            const key = corePublishErrorKey(e.status);
            const msg = key === 'pub.core.ko' ? `${e.status} ${e.code || ''}: ${e.message}` : '';
            out.innerHTML = `<p class="pb-ko">${t(key, { message: msg })}</p>`;
          }
        };
        c2.append(note, go, out, dl);
      } else {
        const note = document.createElement('p'); note.className = 'pb-note'; note.textContent = t('pub.core.note');
        c2.append(note, dl);
      }
    } else if (isCore && this._isNewTable) {
      // rev 4.28: NEW model → real "Publish" button via E11 (creates the LDP container + contract)
      const frag = { tables: { [this._table]: this._fragment.tables[this._table] } };
      const vNew = validateFragment(frag, JSON.stringify(frag).length, 'e11');
      const pNote = document.createElement('p'); pNote.className = 'pb-note';
      pNote.textContent = t('pub.newpkg.note', { table: this._table });
      const lS = document.createElement('label');
      lS.textContent = t('pub.slug');
      const inp = document.createElement('input'); inp.type = 'text'; inp.id = 'newslug'; inp.value = this._table;
      lS.appendChild(inp);
      const go = document.createElement('button'); go.className = 'pb-go'; go.id = 'go';
      go.textContent = t('pub.submit');
      go.disabled = !vNew.ok;
      if (!vNew.ok) { const pe = document.createElement('p'); pe.className = 'pb-ko'; pe.textContent = vNew.errors.slice(0,3).map(e=>e.path+': '+e.message).join(' · '); c2.appendChild(pe); }
      const out = document.createElement('div'); out.id = 'out';
      c2.append(pNote, lS, go, out);
      go.onclick = async () => {
        for (const sample of this._samples) {
          try {
            const pv = await this.api.preview({ fragment: frag, slug: inp.value, data: sample });
            if (pv.report && !pv.report['sh:conforms']) { out.innerHTML = `<p class="pb-ko">${t('pub.sampleBlock')}</p>`; return; }
          } catch (e) { out.innerHTML = `<p class="pb-ko">${e.message}</p>`; return; }
        }
        const payload = { slug: inp.value.trim(), version: '1.0.0', model_fragment: frag, meta: { title_i18n: { en: this._table } } };
        try {
          const res = await this.api.installPackage(payload);
          // the new model now lives in the package → remove it from the core draft
          const d = loadDraft('core');
          if (d?.fragment?.tables?.[this._table]) { delete d.fragment.tables[this._table]; saveDraft('core', d); }
          out.innerHTML = `<p class="pb-ok">${t('pub.okNew', { slug: res.slug, table: this._table, url: `/apps/${res.slug}/shapes` })}</p>`;
        } catch (e) {
          const msg = e.status === 409 ? t('pub.409') : `${e.status} ${e.code}: ${e.message}`;
          out.innerHTML = `<p class="pb-ko">${t('pub.ko', { message: msg })}</p>`;
        }
      };
    } else {
      const lV = document.createElement('label');
      lV.textContent = t('pub.version');
      const sel = document.createElement('select'); sel.id = 'bump';
      const oMin = document.createElement('option'); oMin.value = 'MINOR'; oMin.textContent = t('pub.version.minor', { from: this._currentVersion || '0.0.0', to: this.bumpVersion(this._currentVersion, 'MINOR') });
      const oMaj = document.createElement('option'); oMaj.value = 'MAJOR'; oMaj.textContent = t('pub.version.major', { from: this._currentVersion || '0.0.0', to: this.bumpVersion(this._currentVersion, 'MAJOR') });
      sel.append(oMin, oMaj);
      lV.appendChild(sel);
      const lS = document.createElement('label');
      lS.textContent = t('pub.slug');
      const inp = document.createElement('input'); inp.type = 'text'; inp.id = 'newslug'; inp.value = this._slug ? this._slug + '_v2' : 'new_app';
      lS.appendChild(inp);
      c2.append(lV, lS);
      if (this._slug) {
        const pSup = document.createElement('p'); pSup.className = 'pb-note';
        pSup.textContent = t('pub.supersedes', { slug: this._slug, version: this._currentVersion || '?' });
        c2.appendChild(pSup);
      }
      const go = document.createElement('button'); go.className = 'pb-go'; go.id = 'go';
      go.textContent = t('pub.submit');
      go.disabled = !v.ok;
      const out = document.createElement('div'); out.id = 'out';
      c2.append(go, out);

      go.onclick = async () => {
        // replay samples against the draft contract before submitting
        for (const sample of this._samples) {
          try {
            const pv = await this.api.preview({ fragment: this._fragment, slug: this._slug, data: sample });
            if (pv.report && !pv.report['sh:conforms']) {
              out.innerHTML = `<p class="pb-ko">${t('pub.sampleBlock')}</p>`; return;
            }
          } catch (e) { out.innerHTML = `<p class="pb-ko">${e.message}</p>`; return; }
        }
        const fragment = { ...this._fragment };
        if (this._slug) fragment.supersedes = `${this._slug}@${this._currentVersion || '0.0.0'}`;
        const payload = {
          slug: inp.value,
          version: this.bumpVersion(this._currentVersion, sel.value),
          model_fragment: fragment,
          meta: { title_i18n: { en: inp.value } }
        };
        try {
          const res = await this.api.installPackage(payload);
          clearDraft(this._source);
          out.innerHTML = `<p class="pb-ok">${t('pub.ok', { slug: res.slug, url: `/apps/${res.slug}/shapes` })}</p>`;
        } catch (e) {
          const msg = e.status === 409 ? t('pub.409') : `${e.status} ${e.code}: ${e.message}`;
          out.innerHTML = `<p class="pb-ko">${t('pub.ko', { message: msg })}</p>`;
        }
      };
    }
    main.appendChild(c2);
  }
}

customElements.define('publish-dialog', PublishDialog);
