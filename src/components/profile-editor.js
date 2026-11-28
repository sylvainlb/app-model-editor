// profile-editor.js — screen 3 (semantic profile editor, J6), rev 4.14: business-friendly guided
// mode. The user describes each field in plain language (what it contains, language, shared
// vocabulary) instead of raw keys (node_kind/lang/align). Expert JSON mode kept, clearly labeled.
// Invariants unchanged: guided mode (3 keys per unannotated field + arbitrated AI proposals,
// never applied silently — C11), expert mode (full JSON validated against annexe A on input),
// service fields not editable (R1.4), draft in localStorage only (R2.2), nothing sent to the
// server before screen 5. rev 4.14 bugfix: core model.json fields are SQL-ish strings —
// setKey now goes through ensureStructured() instead of spreading a string.
// rev 4.16 layout: two columns — main content left (fields of the selected table), sidebar right
// (intro explanation, mode switch, draft status); table chips REMOVED (confusing — the screen is
// scoped to the table of the card the user came from, ?table=…).
// rev 4.18: sidebar grouped into LABELED sections (about / mode / draft) so the intro box is
// visually distinct from the mode buttons.
import { validateFragment, RESERVED_TABLES } from '../lib/schema.js'; // rev 4.24: TYPES imported above for the add-field form
import { isServiceField, isAnnotated, editableFields, editableTables, internalTableCount, addField } from '../lib/profile.js';
import { TYPES } from '../lib/schema.js';
import { parseField, ensureStructured, normalizeForEdit, fieldLabel, tableLabel, typeLabelKey, humanize, VOCAB_SUGGESTIONS, semanticChoiceValue, applySemanticChoice } from '../lib/fiche.js';
import { saveDraft, loadDraft } from '../lib/draft.js';
import { createJournal, applyAcceptedProposal } from '../lib/arbitration.js';

const STYLES = `
  .pe-wrap { max-width: 1060px; margin: 0; padding: 4px 10px 30px; font-size: .92rem; }
  .pe-wrap { container-type: inline-size; } /* rev 4.20: breakpoint on the COMPONENT width, not the viewport (the host has its own nav) */
  /* rev 4.16: two-column layout — main left, sidebar right */
  .pe-layout { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: 22px; align-items: start; }
  .pe-side { border-left: 1px solid #e2e8f0; padding-left: 18px; display: flex; flex-direction: column; gap: 10px; position: sticky; top: 8px; }
  /* rev 4.18: labeled groups in the sidebar */
  .pe-group { margin-bottom: 14px; }
  .pe-group > .pe-gtitle { font-size: .72rem; font-weight: 600; text-transform: uppercase; letter-spacing: .05em; color: #64748b; margin: 0 0 6px; }
  .pe-modes.side { flex-direction: column; align-items: stretch; margin: 0; }
  .pe-modes.side .hint { align-self: flex-start; }
  @container (max-width: 880px) { .pe-layout { grid-template-columns: 1fr; } .pe-side { order: -1; border-left: 0; padding-left: 0; position: static; border-bottom: 1px solid #e2e8f0; padding-bottom: 12px; } } /* rev 4.20: when stacked, the sidebar (what is this page / mode / status) goes ABOVE the content, not below */
  .pe-wrap h3 { margin: 14px 0 2px; font-size: 1.05rem; }
  .pe-intro { color: #475569; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 14px; margin: 10px 0 14px; }
  .pe-modes { display: flex; gap: 8px; margin: 8px 0 4px; }
  .pe-modes button { border: 1px solid #cbd5e1; background: #fff; border-radius: 8px; padding: 6px 12px; cursor: pointer; font-size: .85rem; }
  .pe-modes button.active { background: #0f172a; color: #fff; border-color: #0f172a; }
  .pe-modes .hint { color: #64748b; font-size: .78rem; align-self: center; }
  .pe-progress { color: #0f172a; font-weight: 600; margin: 6px 0 12px; }
  .pe-banner { border-radius: 8px; padding: 8px 12px; margin: 8px 0; font-size: .85rem; }
  .pe-banner.ok { background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; }
  .pe-banner.ko { background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; }
  .pe-errors { color: #991b1b; font-size: .8rem; margin: 4px 0 10px; padding-left: 18px; }
  /* rev 4.17: rows compacted — center-aligned head, tighter padding, single-flow controls */
  .pe-field { border: 1px solid #e2e8f0; border-radius: 10px; padding: 8px 12px; margin-bottom: 8px; }
  .pe-field .pe-fhead { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .pe-field .pe-fhead b { font-size: .95rem; }
  .pe-field .pe-fhead .raw { color: #94a3b8; font-size: .78rem; font-family: ui-monospace, monospace; }
  .pe-field .pe-fhead .ty { color: #64748b; font-size: .8rem; }
  .pe-badge { font-size: .7rem; border-radius: 999px; padding: 2px 8px; margin-left: auto; }
  .pe-fhead .pe-ai { flex: none; }
  .pe-badge.todo { background: #fff7ed; color: #9a3412; border: 1px solid #fed7aa; }
  .pe-badge.done { background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; }
  .pe-controls { display: flex; flex-wrap: wrap; gap: 6px 14px; margin-top: 6px; align-items: flex-end; }
  .pe-controls label { display: flex; flex-direction: column; gap: 2px; font-size: .75rem; color: #475569; }
  .pe-controls select, .pe-controls input[type=text] { border: 1px solid #cbd5e1; border-radius: 7px; padding: 4px 7px; font-size: .83rem; background: #fff; }
  .pe-controls input[type=checkbox] { margin-right: 5px; }
  .pe-controls .chk { flex-direction: row; align-items: center; font-size: .85rem; color: #0f172a; }
  .pe-ai { border: 1px solid #c7d2fe; background: #eef2ff; color: #3730a3; border-radius: 7px; padding: 4px 10px; cursor: pointer; font-size: .8rem; }
  .pe-proposal { border: 1px dashed #a5b4fc; background: #eef2ff; border-radius: 10px; padding: 10px 14px; margin: 10px 0; }
  .pe-proposal .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-top: 6px; }
  .pe-proposal input { border: 1px solid #cbd5e1; border-radius: 7px; padding: 5px 8px; font-size: .85rem; }
  .pe-proposal button { border: 1px solid #cbd5e1; background: #fff; border-radius: 7px; padding: 5px 10px; cursor: pointer; font-size: .8rem; }
  .pe-note { color: #64748b; font-size: .78rem; margin-top: 4px; }
  .pe-nav { display: flex; gap: 10px; margin-top: 16px; align-items: center; }
  .pe-nav button { border: 1px solid #cbd5e1; background: #fff; border-radius: 8px; padding: 7px 14px; cursor: pointer; font-size: .85rem; }
  .pe-nav button.primary { background: #0f172a; color: #fff; border-color: #0f172a; }
  .pe-alldone { color: #065f46; font-weight: 600; }
  textarea.pe-json { width: 100%; box-sizing: border-box; font-family: ui-monospace, monospace; font-size: .8rem; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px; }
`;

export class ProfileEditor extends HTMLElement {
  set source(v) { this._source = v; }
  get source() { return this._source; }
  set table(v) { this._table = v; }   // rev 4.15: table selected on the model card (deep link ?table=)
  get table() { return this._table; }

  connectedCallback() {
    if (!this._style) {
      const s = document.createElement('style'); s.textContent = STYLES;
      this._style = s; this.appendChild(s);
    }
    this.load();
  }

  async load() {
    this._clear(); 
    const loading = document.createElement('p'); loading.textContent = this.i18n.t('common.loading'); this.appendChild(loading);
    const slug = this._source === 'core' ? null : this._source;
    const frag = await (slug ? this.api.fragment(slug) : this.api.coreFragment());
    const draft = loadDraft(this._source);
    // rev 4.15: normalize once — the core model.json (SQL-ish strings + core-only root keys
    // $comment/base_iri/business_rules) would otherwise show 79 false schema errors.
    this._fragment = normalizeForEdit(draft?.fragment || frag.model);
    this._base = frag.model;
    this._journal = createJournal(localStorage);
    this._mode = draft?.mode || 'guided';
    if (!this._table || !editableTables(this._fragment).includes(this._table)) {
      this._table = editableTables(this._fragment)[0] || null; // first business table
    }
    this.render();
  }

  _clear() { // rev 4.15: remove everything except the <style> (text nodes too — "Loading…" leaked)
    for (const n of [...this.childNodes]) if (n !== this._style) n.remove();
  }

  persist() {
    saveDraft(this._source, { fragment: this._fragment, mode: this._mode, updatedAt: new Date().toISOString() });
  }

  unannotated() {
    return editableFields(this._fragment).filter((u) => !u.annotated);
  }

  setKey(table, field, key, value) {
    const t = this._fragment.tables[table];
    // rev 4.14: normalize first — core model.json fields are SQL-ish strings, spreading one
    // would corrupt the draft; ensureStructured maps them to the annexe-A shape.
    const base = ensureStructured(t.fields[field]);
    if (value === undefined || value === '' || value === false) delete base[key];
    else base[key] = value;
    t.fields[field] = base;
    this.persist(); this.render();
  }

  async proposeAlignment(table, field) {
    // J7: ask the workstream-5 assistant endpoint; the proposal is recorded PENDING in the
    // arbitration journal and applied only on explicit accept (C11) — never silently.
    const endpoint = this.aiEndpoint || localStorage.getItem('app-model-editor:ai') || '';
    try {
      const { askAssistant } = await import('../lib/ai.js');
      const def = ensureStructured(this._fragment.tables[table].fields[field]);
      const { proposals } = await askAssistant({
        endpoint,
        prompt: `propose a shared-vocabulary alignment for field ${table}.${field} (type ${def.type})`,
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
    const t = (k, vars) => this.i18n.t(k, vars);
    const lang = this.i18n.locale || 'en';
    this._clear();

    const wrap = document.createElement('div'); wrap.className = 'pe-wrap';

    const back = document.createElement('button'); back.textContent = '← ' + t('profile.nav.back');
    back.onclick = () => this.dispatchEvent(new CustomEvent('navigate', { detail: { view: 'card', source: this._source, table: this._table }, bubbles: true }));
    const h2 = document.createElement('h2');
    h2.textContent = t('profile.title', { source: this._source === 'core' ? t('state.core') : this._source });

    // rev 4.16: two columns — main (left) = fields of the selected table; sidebar (right) =
    // intro, mode switch, draft status. Table chips REMOVED (rev 4.15) — they invited editing
    // other models from here and created confusion; the screen stays scoped to ?table=….
    const layout = document.createElement('div'); layout.className = 'pe-layout';
    const main = document.createElement('div'); main.className = 'pe-main';
    const side = document.createElement('aside'); side.className = 'pe-side';

    const intro = document.createElement('p'); intro.className = 'pe-intro';
    intro.textContent = t('profile.intro');

    // mode switch — guided (default) vs expert JSON, vertical in the sidebar (rev 4.16)
    const modes = document.createElement('div'); modes.className = 'pe-modes side';
    const bG = document.createElement('button'); bG.textContent = t('profile.mode.guided');
    if (this._mode === 'guided') bG.className = 'active';
    const bE = document.createElement('button'); bE.textContent = t('profile.mode.expert');
    if (this._mode === 'expert') bE.className = 'active';
    const hint = document.createElement('span'); hint.className = 'hint';
    hint.textContent = this._mode === 'guided' ? t('profile.mode.guidedHint') : t('profile.mode.expertHint');
    bG.onclick = () => { this._mode = 'guided'; this.persist(); this.render(); };
    bE.onclick = () => { this._mode = 'expert'; this.persist(); this.render(); };
    modes.append(bG, bE, hint);

    // validation banner — plain language, in the sidebar (rev 4.16). Rev 4.15: the core
    // model.json is validated in the 'core' dialect (fk to any table / core keys are legitimate).
    const dialect = this._source === 'core' ? 'core' : 'e11';
    const v = validateFragment(this._fragment, undefined, dialect);
    const banner = document.createElement('div');
    banner.className = 'pe-banner ' + (v.ok ? 'ok' : 'ko');
    banner.textContent = v.ok ? t('profile.banner.ok') : t('profile.banner.ko', { n: v.errors.length });

    const internalN = internalTableCount(this._fragment);
    const inote = document.createElement('p'); inote.className = 'pe-note';
    inote.textContent = internalN ? t('profile.internalNote', { n: internalN }) : '';

    // rev 4.18: each sidebar block gets its own label — the mode buttons no longer look
    // like they belong to the intro box
    const gAbout = document.createElement('div'); gAbout.className = 'pe-group';
    const tAbout = document.createElement('p'); tAbout.className = 'pe-gtitle'; tAbout.textContent = t('profile.side.about');
    gAbout.append(tAbout, intro);
    const gMode = document.createElement('div'); gMode.className = 'pe-group';
    const tMode = document.createElement('p'); tMode.className = 'pe-gtitle'; tMode.textContent = t('profile.side.mode');
    gMode.append(tMode, modes);
    const gDraft = document.createElement('div'); gDraft.className = 'pe-group';
    const tDraft = document.createElement('p'); tDraft.className = 'pe-gtitle'; tDraft.textContent = t('profile.side.draft');
    gDraft.append(tDraft, banner);
    if (!v.ok) {
      const ul = document.createElement('ul'); ul.className = 'pe-errors';
      for (const e of v.errors.slice(0, 20)) { const li = document.createElement('li'); li.textContent = `${e.path}: ${e.message}`; ul.appendChild(li); }
      gDraft.appendChild(ul);
    }
    side.append(gAbout, gMode, gDraft, inote);
    layout.append(main, side);
    wrap.append(back, h2, layout);

    if (this._mode === 'expert') {
      const note = document.createElement('p'); note.className = 'pe-note'; note.textContent = t('profile.expert.note');
      const ta = document.createElement('textarea');
      ta.className = 'pe-json'; ta.rows = 28;
      ta.value = JSON.stringify(this._fragment, null, 2);
      ta.oninput = () => {
        try {
          const parsed = JSON.parse(ta.value);
          const vv = validateFragment(parsed, undefined, dialect);
          if (vv.ok) { this._fragment = parsed; this.persist(); banner.className = 'pe-banner ok'; banner.textContent = t('profile.banner.ok'); }
          else { banner.className = 'pe-banner ko'; banner.textContent = t('profile.banner.ko', { n: vv.errors.length }) + ' — ' + t('profile.banner.notSaved'); }
        } catch { banner.className = 'pe-banner ko'; banner.textContent = t('profile.banner.json'); }
      };
      main.appendChild(this._addFieldToggle(t)); // rev 4.29: collapsed behind a button in expert mode too
      main.append(note, ta);
      this.appendChild(wrap);
      this._appendNav(main);
      return;
    }

    // ---- guided mode (rev 4.14 + 4.15): one card per business field OF THE SELECTED TABLE ----
    const rows = editableFields(this._fragment).filter((r) => r.table === this._table);
    const total = rows.length, done = rows.filter((r) => r.annotated).length;
    const thead = document.createElement('h3');
    thead.textContent = this._table ? tableLabel(this._fragment.tables[this._table], this._table, lang) : '';
    const prog = document.createElement('p'); prog.className = 'pe-progress';
    prog.textContent = total ? t('profile.progress', { done, total }) : t('profile.allDone');
    main.append(thead, prog);

    const dl = document.createElement('datalist'); dl.id = 'pe-vocab';
    for (const s of VOCAB_SUGGESTIONS) {
      const o = document.createElement('option'); o.value = s.value; o.label = t(s.labelKey); dl.appendChild(o);
    }

    for (const u of rows) {
      const def = ensureStructured(u.def);
      const card = document.createElement('div'); card.className = 'pe-field';
      const head = document.createElement('div'); head.className = 'pe-fhead';
      const label = document.createElement('b'); label.textContent = fieldLabel(def, u.field, lang);
      const raw = document.createElement('span'); raw.className = 'raw'; raw.textContent = `${u.table}.${u.field}`;
      const ty = document.createElement('span'); ty.className = 'ty'; ty.textContent = t(typeLabelKey(parseField(u.def)));
      const badge = document.createElement('span');
      badge.className = 'pe-badge ' + (u.annotated ? 'done' : 'todo');
      badge.textContent = u.annotated ? t('profile.badge.done') : t('profile.badge.todo');
      // rev 4.17: AI button in the card header (next to the badge) so the 3 questions
      // fit on one row → shorter cards
      const ai0 = document.createElement('button'); ai0.className = 'pe-ai'; ai0.textContent = t('profile.field.ai');
      ai0.onclick = () => this.proposeAlignment(u.table, u.field);
      head.append(label, raw, ty, badge, ai0);
      card.appendChild(head);

      const controls = document.createElement('div'); controls.className = 'pe-controls';

      // Q1 — what does this field contain? (rev 4.21: business-meaningful choices mapping to
      // node_kind + shared vocabulary, not the bare literal/iri dichotomy)
      const l1 = document.createElement('label');
      const sel = document.createElement('select');
      const addOpt = (value, label) => { const o = document.createElement('option'); o.value = value; o.textContent = label; sel.appendChild(o); };
      addOpt('', t('profile.kind.choose'));
      addOpt('literal', t('profile.kind.literal'));
      addOpt('iri', t('profile.kind.iri'));
      for (const v of VOCAB_SUGGESTIONS) addOpt('vocab:' + v.value, t(v.labelKey));
      const cur = semanticChoiceValue(def);
      if (cur === 'custom') addOpt('custom', def.align); // keep a manually-set vocabulary visible
      sel.value = cur;
      sel.onchange = () => {
        const nf = applySemanticChoice(ensureStructured(u.def), sel.value);
        this._fragment.tables[u.table].fields[u.field] = nf;
        this.persist(); this.render();
      };
      l1.append(t('profile.field.kind'), sel);

      // Q2 — multilingual text? (lang)
      const l2 = document.createElement('label'); l2.className = 'chk';
      const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = def.lang === true;
      cb.onchange = () => this.setKey(u.table, u.field, 'lang', cb.checked || undefined);
      l2.append(cb, t('profile.field.lang'));

      // Q3 — shared vocabulary (align), optional, with suggestions
      const l3 = document.createElement('label');
      const inp = document.createElement('input'); inp.type = 'text'; inp.setAttribute('list', 'pe-vocab');
      inp.placeholder = t('profile.field.alignPh'); inp.size = 18; inp.value = def.align || '';
      inp.onchange = () => this.setKey(u.table, u.field, 'align', inp.value.trim() || undefined);
      l3.append(t('profile.field.align'), inp);

      controls.append(l1, l2, l3);
      card.appendChild(controls);
      main.appendChild(card);
    }
    main.appendChild(dl);
    // rev 4.29: the add-field form sits at the BOTTOM of the list and only appears when the
    // user clicks "+ Add a field" (rev 4.25 had it always visible at the top)
    main.appendChild(this._addFieldToggle(t));


    if (!rows.length) {
      // rev 4.27: a brand-new model has no business fields yet (only the system id)
      const p = document.createElement('p'); p.className = 'pe-note'; p.textContent = t('profile.emptyTable'); main.appendChild(p);
    }

    // pending AI proposals — accept/refuse, never silent (C11)
    const pend = this._journal.list().filter((e) => e.status === 'pending');
    for (const e of pend) {
      const pc = document.createElement('div'); pc.className = 'pe-proposal';
      const title = document.createElement('div');
      title.innerHTML = `<b>${t('profile.proposal.title')}</b> — ${e.summary}`;
      const row = document.createElement('div'); row.className = 'row';
      const input = document.createElement('input'); input.id = `pv-${e.id}`; input.placeholder = t('profile.proposal.valuePh');
      input.value = e.payload?.value || '';
      const bA = document.createElement('button'); bA.textContent = t('profile.proposal.apply');
      const bR = document.createElement('button'); bR.textContent = t('profile.proposal.refuse');
      bA.onclick = () => this.acceptProposal(e.id, input.value || undefined);
      bR.onclick = () => this.refuseProposal(e.id);
      const note = document.createElement('div'); note.className = 'pe-note'; note.textContent = t('profile.proposal.note');
      row.append(input, bA, bR);
      pc.append(title, row, note);
      main.appendChild(pc);
    }

    this.appendChild(wrap);
    this._appendNav(main);
  }


  // rev 4.29: "+ Add a field" button at the bottom of the list; the form appears only on click
  _addFieldToggle(t) {
    const box = document.createElement('div');
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'pe-ai'; b.textContent = '+ ' + t('profile.add.toggle');
    b.style.marginTop = '4px';
    b.onclick = () => { this._showAdd = !this._showAdd; this.render(); };
    box.appendChild(b);
    if (this._showAdd) box.appendChild(this._addFieldCard(t));
    return box;
  }

  // rev 4.24/4.25: "add a field" card — rendered at the TOP of the main column in BOTH modes
  // (rev 4.25 fix: it was at the bottom, below the fold, and hidden in expert mode)
  _addFieldCard(t) {
  const add = document.createElement('div'); add.className = 'pe-field';
  const ah = document.createElement('div'); ah.className = 'pe-fhead';
  const ab = document.createElement('b'); ab.textContent = t('profile.add.title');
  ah.appendChild(ab); add.appendChild(ah);
  const ac = document.createElement('div'); ac.className = 'pe-controls';
  const lN = document.createElement('label');
  const inN = document.createElement('input'); inN.type = 'text'; inN.placeholder = t('profile.add.namePh'); inN.size = 18;
  lN.append(t('profile.add.name'), inN);
  const lT = document.createElement('label');
  const selT = document.createElement('select');
  const typeLabel = { text: 'fiche.type.text', numeric: 'fiche.type.number', bigint: 'fiche.type.integer', boolean: 'fiche.type.boolean', timestamptz: 'fiche.type.datetime', jsonb: 'fiche.type.json' };
  for (const ty of TYPES) { const o = document.createElement('option'); o.value = ty; o.textContent = t(typeLabel[ty] || ty); selT.appendChild(o); }
  lT.append(t('profile.add.type'), selT);
  const lR = document.createElement('label'); lR.className = 'chk';
  const cbR = document.createElement('input'); cbR.type = 'checkbox';
  lR.append(cbR, t('profile.add.required'));
  const bAdd = document.createElement('button'); bAdd.className = 'pe-ai'; bAdd.textContent = '+ ' + t('profile.add.submit');
  const errP = document.createElement('p'); errP.className = 'pe-note'; errP.style.color = '#991b1b';
  bAdd.onclick = () => {
    const res = addField(this._fragment, this._table, { name: inN.value.trim(), type: selT.value, required: cbR.checked });
    if (!res.ok) { errP.textContent = res.errors.map(e => t('profile.add.error', { msg: e })).join(' · '); return; }
    this._fragment = res.fragment;
    this.persist(); this.render();
  };
  ac.append(lN, lT, lR, bAdd);
  add.append(ac, errP);
  const anote = document.createElement('p'); anote.className = 'pe-note'; anote.textContent = t('profile.add.note');
  add.appendChild(anote);
    return add;
  }

  _appendNav(wrap) {
    const t = (k) => this.i18n.t(k);
    const nav = document.createElement('div'); nav.className = 'pe-nav';
    const go = (view) => () => this.dispatchEvent(new CustomEvent('navigate', { detail: { view, source: this._source, table: this._table }, bubbles: true }));
    const bT = document.createElement('button'); bT.textContent = t('profile.nav.test'); bT.onclick = go('test');
    const bP = document.createElement('button'); bP.className = 'primary'; bP.textContent = t('profile.nav.publish'); bP.onclick = go('publish');
    nav.append(bT, bP);
    wrap.appendChild(nav);
  }
}

customElements.define('profile-editor', ProfileEditor);
