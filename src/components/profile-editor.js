// profile-editor.js — écran 3 (éditeur du profil sémantique, J6): mode guidé (choix des 3 clés
// par champ non annoté + propositions IA arbitrées) et mode expert (JSON complet, validation
// annexe A v0.4 à la saisie). Invariants continus : schéma respecté, champs de service non
// éditables, noms de tables réservés refusés. Brouillon en localStorage (R2.2), aucun envoi
// serveur sans l'écran 5.
import { validateFragment, RESERVED_TABLES } from '../lib/schema.js';
import { isServiceField, isAnnotated } from '../lib/profile.js';
import { saveDraft, loadDraft } from '../lib/draft.js';
import { createJournal, applyAcceptedProposal } from '../lib/arbitration.js';

export class ProfileEditor extends HTMLElement {
  set source(v) { this._source = v; }
  get source() { return this._source; }

  connectedCallback() { this.load(); }

  async load() {
    this.textContent = this.i18n.t('common.loading');
    const slug = this._source === 'core' ? null : this._source;
    const frag = await (slug ? this.api.fragment(slug) : this.api.coreFragment());
    const draft = loadDraft(this._source);
    this._fragment = draft?.fragment || frag.model;
    this._base = frag.model;
    this._journal = createJournal(localStorage);
    this._mode = draft?.mode || 'guided';
    this.render();
  }

  persist() {
    saveDraft(this._source, { fragment: this._fragment, mode: this._mode, updatedAt: new Date().toISOString() });
  }

  unannotated() {
    const out = [];
    for (const [t, td] of Object.entries(this._fragment.tables || {})) {
      for (const [f, fd] of Object.entries(td.fields || {})) {
        if (isServiceField(f, td) || isAnnotated(fd)) continue;
        out.push({ table: t, field: f, def: fd });
      }
    }
    return out;
  }

  setKey(table, field, key, value) {
    const t = this._fragment.tables[table];
    t.fields[field] = { ...t.fields[field], [key]: value };
    this.persist(); this.render();
  }

  async proposeAlignment(table, field) {
    // J7: ask the chantier-5 assistant endpoint; the proposal is recorded PENDING in the
    // arbitration journal and applied only on explicit accept (C11) — never silently.
    const endpoint = this.aiEndpoint || localStorage.getItem('app-model-editor:ai') || '';
    try {
      const { askAssistant } = await import('../lib/ai.js');
      const { proposals } = await askAssistant({
        endpoint,
        prompt: `propose a shared-vocabulary alignment for field ${table}.${field} (type ${this._fragment.tables[table].fields[field].type})`,
        context: { source: this._source, fragment: this._fragment }
      });
      const p = proposals.find(x => x.kind === 'align_proposal' && x.valid && x.payload.field === field)
        || proposals.find(x => x.kind === 'align_proposal' && x.valid);
      if (p) {
        const e = this._journal.propose({ kind: p.kind, summary: p.summary, payload: p.payload });
        this._pending = e;
      }
    } catch { /* no endpoint configured → manual choice only */ }
    this.render();
  }

  acceptProposal(id, value) {
    const e = this._journal.decide(id, 'accepted');
    e.payload.value = value ?? e.payload.value;
    this._fragment = applyAcceptedProposal(this._fragment, e);
    this.persist(); this.render();
  }

  refuseProposal(id) { this._journal.decide(id, 'refused'); this._pending = null; this.render(); }

  render() {
    const t = k => this.i18n.t(k);
    this.innerHTML = '';
    const back = document.createElement('button'); back.textContent = '← ' + t('common.back');
    back.onclick = () => this.dispatchEvent(new CustomEvent('navigate', { detail: { view: 'card', source: this._source }, bubbles: true }));
    const h2 = document.createElement('h2'); h2.textContent = `Profile — ${this._source}`;
    const modeSel = document.createElement('div');
    modeSel.innerHTML = `<button data-m="guided" ${this._mode === 'guided' ? 'class="active"' : ''}>Guided</button>
                         <button data-m="expert" ${this._mode === 'expert' ? 'class="active"' : ''}>Expert JSON</button>`;
    modeSel.querySelectorAll('button').forEach(b => b.onclick = () => { this._mode = b.dataset.m; this.persist(); this.render(); });
    this.append(back, h2, modeSel);

    const v = validateFragment(this._fragment);
    const banner = document.createElement('div');
    banner.className = v.ok ? 'ok' : 'ko';
    banner.textContent = v.ok ? 'fragment valid (annexe A v0.4)' : `${v.errors.length} schema error(s)`;
    this.appendChild(banner);
    if (!v.ok) {
      const ul = document.createElement('ul');
      for (const e of v.errors.slice(0, 20)) { const li = document.createElement('li'); li.textContent = `${e.path}: ${e.message}`; ul.appendChild(li); }
      this.appendChild(ul);
    }

    if (this._mode === 'expert') {
      const ta = document.createElement('textarea');
      ta.rows = 28; ta.style.width = '100%';
      ta.value = JSON.stringify(this._fragment, null, 2);
      ta.oninput = () => {
        try {
          const parsed = JSON.parse(ta.value);
          const vv = validateFragment(parsed);
          if (vv.ok) { this._fragment = parsed; this.persist(); banner.className = 'ok'; banner.textContent = 'fragment valid (annexe A v0.4)'; }
          else { banner.className = 'ko'; banner.textContent = `${vv.errors.length} schema error(s) — draft NOT saved until valid`; }
        } catch { banner.className = 'ko'; banner.textContent = 'invalid JSON'; }
      };
      this.appendChild(ta);
      return;
    }

    // guided mode
    const list = document.createElement('div');
    for (const u of this.unannotated()) {
      const row = document.createElement('div');
      row.className = 'field-row';
      row.innerHTML = `<b>${u.table}.${u.field}</b> (${u.def.type})
        <select data-k="node_kind"><option value="">node_kind…</option><option value="literal">literal</option><option value="iri">iri</option></select>
        <label><input type="checkbox" data-k="lang"> lang</label>
        <input data-k="align" placeholder="align (geo:lat, dcterms:…)" size="24">
        <button data-ai>propose (IA)</button>`;
      row.querySelectorAll('[data-k]').forEach(el => el.onchange = () => {
        const k = el.dataset.k;
        this.setKey(u.table, u.field, k, el.type === 'checkbox' ? el.checked : (el.value || undefined));
        if (el.value === '' || el.value === undefined) { const f = this._fragment.tables[u.table].fields[u.field]; delete f[k]; this.persist(); this.render(); }
      });
      row.querySelector('[data-ai]').onclick = () => this.proposeAlignment(u.table, u.field);
      list.appendChild(row);
    }
    if (!this.unannotated().length) list.innerHTML = '<p>all fields annotated ✔</p>';
    this.appendChild(list);

    // pending IA proposals — accept/refuse, never silent (C11)
    const pend = this._journal.list().filter(e => e.status === 'pending');
    for (const e of pend) {
      const card = document.createElement('div');
      card.className = 'proposal';
      card.innerHTML = `<span>${e.summary}</span>
        <input id="pv-${e.id}" placeholder="IRI proposée">
        <button data-a>accept</button> <button data-r>refuse</button>`;
      card.querySelector('[data-a]').onclick = () => this.acceptProposal(e.id, card.querySelector(`#pv-${e.id}`).value || undefined);
      card.querySelector('[data-r]').onclick = () => this.refuseProposal(e.id);
      this.appendChild(card);
    }

    const nav = document.createElement('p');
    const go = (view) => () => this.dispatchEvent(new CustomEvent('navigate', { detail: { view, source: this._source }, bubbles: true }));
    const bT = document.createElement('button'); bT.textContent = '→ test zone'; bT.onclick = go('test');
    const bP = document.createElement('button'); bP.textContent = '→ publish'; bP.onclick = go('publish');
    nav.append(bT, ' · ', bP);
    this.appendChild(nav);
  }
}

customElements.define('profile-editor', ProfileEditor);
