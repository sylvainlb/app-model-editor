// model-card.js — screen 2 (model card, J5). rev 4.8: business-friendly overview per table —
// localized labels, plain-language types, required/optional, closed values as badges,
// references and semantic profile in plain words. The technical table (raw types, IRIs)
// stays available folded under "Technical details", and the contract/JSON tabs stay
// read-only expert views. Nothing here mutates anything.
import { isServiceField, semanticOf } from '../lib/profile.js';
import { tableLabel, splitFields, semanticNote } from '../lib/fiche.js';

// rev 4.9: self-contained styles (the host may not import the package styles.css)
const STYLES = `
  .tabs { display: flex; gap: 6px; flex-wrap: wrap; margin: 10px 0 14px; }
  .tabs button { border: 1px solid #cbd5e1; background: #fff; padding: 5px 12px; border-radius: 999px; cursor: pointer; font: inherit; font-size: .85rem; }
  .tabs button.active { background: #0f172a; color: #fff; border-color: #0f172a; }
  .badge { display: inline-block; padding: 2px 10px; border-radius: 999px; font-size: .72rem; font-weight: 600; }
  .badge.published { background: #d1fae5; color: #065f46; }
  .badge.not-published { background: #f1f5f9; color: #64748b; }
  .badge.internal { background: #e8e8e8; color: #555; }
  .badge.required { background: #fee2e2; color: #991b1b; }
  .badge.optional { background: #f1f5f9; color: #64748b; }
  .badge.closed { background: #e0f2fe; color: #075985; margin-right: 4px; }
  .fiche-head h2 { display: inline; margin-right: 10px; }
  .fiche-sub { color: #64748b; font-size: .85rem; margin: 2px 0 10px; }
  .fiche-summary { color: #334155; font-size: .9rem; margin: 6px 0 12px; }
  .field-row { display: flex; gap: 10px; align-items: baseline; padding: 7px 4px; border-bottom: 1px solid #f1f5f9; flex-wrap: wrap; }
  .field-row .fl { font-weight: 600; min-width: 140px; }
  .field-row .ft { color: #475569; font-size: .85rem; }
  .field-row .fm { color: #475569; font-size: .82rem; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .field-row .sem { color: #0f766e; font-size: .82rem; }
  details.fold { margin: 10px 0; color: #64748b; font-size: .85rem; }
  details.fold summary { cursor: pointer; }
  /* rev 4.12 — page hierarchy: centered column, header with actions right, stats chips, titled section */
  .fiche-wrap { max-width: 860px; margin: 0; padding: 4px 10px 30px; } /* rev 4.13: left-aligned in the content zone, no void on the left */
  .fl .fd { color: #64748b; font-size: .8rem; font-weight: 400; margin-top: 1px; }
  .back-link { border: none; background: none; color: #475569; cursor: pointer; font-size: .85rem; padding: 0; margin-bottom: 8px; }
  .back-link:hover { color: #0f172a; text-decoration: underline; }
  .fiche-head { display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap; }
  .fiche-head h2 { margin: 0; font-size: 1.5rem; }
  .fiche-actions { display: flex; gap: 8px; }
  .fiche-actions button { border: 1px solid #cbd5e1; background: #fff; border-radius: 8px; padding: 6px 12px; font-size: .85rem; cursor: pointer; }
  .fiche-actions button:hover { border-color: #0f172a; }
  .fiche-sub { color: #64748b; font-size: .88rem; margin: 8px 0 10px; }
  .fiche-stats { display: flex; gap: 8px; margin: 0 0 4px; flex-wrap: wrap; }
  .stat-chip { background: #f1f5f9; border-radius: 999px; padding: 3px 12px; font-size: .8rem; color: #334155; }
  .section-title { margin: 26px 0 4px; font-size: 1.05rem; }
  .field-row { padding: 9px 2px; }
`;

export class ModelCard extends HTMLElement {
  set source(v) { this._source = v; if (this.isConnected) this.load(); }
  get source() { return this._source; }
  // rev 4.7: table selected from the gallery card (deep link ?table=buildings)
  set table(v) { this._table = v; if (this.isConnected && this._frag) this.render(); }
  get table() { return this._table; }

  connectedCallback() {
    if (!document.getElementById('model-card-styles')) {
      const st = document.createElement('style');
      st.id = 'model-card-styles';
      st.textContent = STYLES;
      document.head.appendChild(st);
    }
    this.load();
  }

  async load() {
    const t = k => this.i18n.t(k);
    this.textContent = t('common.loading');
    try {
      const slug = this._source === 'core' ? null : this._source;
      const [frag, contract] = await Promise.all([
        slug ? this.api.fragment(slug) : this.api.coreFragment(),
        (slug ? this.api.contract(slug) : this.api.coreContract()).catch(e => ({ error: e.message }))
      ]);
      this._frag = frag.model;
      this._contract = contract;
      this.render();
    } catch (e) {
      this.textContent = `${t('common.error')}: ${e.message}`;
    }
  }

  render() {
    const t = k => this.i18n.t(k);
    const lang = this.i18n.locale || 'en';
    const slug = this._source === 'core' ? null : this._source;
    const base = this.apiBase || '';
    const tables = Object.keys(this._frag.tables || {});
    this.innerHTML = '';
    // rev 4.12 — page hierarchy: back link, header (title left, actions right), stats chips,
    // titled "Fields" section, folds at the bottom; centered column with breathing room.
    const wrap = document.createElement('div'); wrap.className = 'fiche-wrap';
    const back = document.createElement('button');
    back.className = 'back-link';
    back.textContent = '← ' + t('common.back');
    back.onclick = () => this.dispatchEvent(new CustomEvent('navigate', { detail: { view: 'gallery' }, bubbles: true }));
    // rev 4.10: one model per page — no table tabs; switch via "Back to gallery" (deep link ?table=)
    const current = this._table && tables.includes(this._table) ? this._table : tables[0];
    const td = current ? this._frag.tables[current] : null;
    const nav = (view) => () => this.dispatchEvent(new CustomEvent('navigate', { detail: { view, source: this._source, table: this._table }, bubbles: true }));
    const actions = document.createElement('div'); actions.className = 'fiche-actions';
    for (const [key, view] of [['fiche.action.edit', 'edit'], ['fiche.action.test', 'test'], ['fiche.action.publish', 'publish']]) {
      const b = document.createElement('button'); b.textContent = t(key); b.onclick = nav(view); actions.appendChild(b);
    }
    const head = document.createElement('div'); head.className = 'fiche-head';
    const h2 = document.createElement('h2');
    h2.textContent = current ? tableLabel(td, current, lang) : (slug || t('state.core'));
    head.append(h2, actions);
    const badge = td ? (td.published ? `<span class="badge published">${t('fiche.badge.published')}</span>`
      : td.internal ? `<span class="badge internal">${t('fiche.badge.internal')}</span>`
      : `<span class="badge not-published">${t('fiche.badge.notPublished')}</span>`) : '';
    const sub = document.createElement('p'); sub.className = 'fiche-sub';
    sub.innerHTML = `${slug ? 'package ' + slug : t('state.core')} · ${badge}`;
    const { business } = td ? splitFields(td, base, slug, current, lang, t) : { business: [] };
    const stats = document.createElement('div'); stats.className = 'fiche-stats';
    const chip = (txt) => { const s = document.createElement('span'); s.className = 'stat-chip'; s.textContent = txt; return s; };
    stats.appendChild(chip(`${business.length} ${t('fiche.fields.count')}`));
    const refs = business.filter((s) => s.reference).length;
    if (refs) stats.appendChild(chip(`${refs} ${t('fiche.summary.references')}`));
    const h3 = document.createElement('h3'); h3.className = 'section-title'; h3.textContent = t('fiche.section.fields');
    const panel = document.createElement('div');

    // --- business overview of one table (rev 4.8/4.9): summary line + simple field rows,
    //     system fields and technical table folded once at the bottom ---
    const overview = (table) => {
      const td = this._frag.tables[table];
      const { business, system } = splitFields(td, base, slug, table, lang, t);
      const row = (s) => `
        <div class="field-row">
          <span class="fl"><strong>${s.label}</strong>${s.service ? ' 🔒' : ''}${s.description ? `<div class="fd">${s.description}</div>` : ''}</span>
          <span class="ft">${s.typeLabel}</span>
          <span class="badge ${s.required ? 'required' : 'optional'}">${s.cardinalityLabel}</span>
          <span class="fm">${s.closedValues.map((v) => `<span class="badge closed">${v}</span>`).join('')}
            ${s.reference ? `<span>🔗 ${t('fiche.reference', { target: s.reference })}</span>` : ''}</span>
          ${s.semNote ? `<span class="sem">${s.semNote}</span>` : ''}
        </div>`;
      return `
        <div>${business.map(row).join('')}</div>
        ${system.length ? `<details class="fold"><summary>${t('fiche.system.fields')} (${system.length})</summary>${system.map(row).join('')}</details>` : ''}
        <details class="fold"><summary>${t('fiche.expert.table')}</summary>${technicalTable(td, table)}</details>`;
    };

    // --- technical table (raw types, IRIs) — expert fold (rev 4.8) ---
    const technicalTable = (td, table) => {
      const rows = Object.entries(td.fields || {}).map(([name, raw]) => {
        const sem = semanticOf(typeof raw === 'object' ? raw : {}, base, slug, table, name);
        const service = isServiceField(name, td);
        const rawStr = typeof raw === 'string' ? raw : [raw.type, raw.serial ? 'serial' : null, raw.not_null ? 'not null' : null, raw.check_in ? `check in (${raw.check_in.join(',')})` : null, raw.fk ? `fk ${raw.fk}` : null].filter(Boolean).join(' · ');
        return `<tr class="${service ? 'service' : ''}">
          <td>${name}${service ? ' 🔒' : ''}</td><td>${rawStr}</td>
          <td>${(typeof raw === 'object' && raw.not_null) || /not null/i.test(String(raw)) ? t('fiche.required') : t('fiche.optional')}</td>
          <td>${(typeof raw === 'object' ? raw.check_in || [] : (String(raw).match(/check in \((.*)\)/i)?.[1] || '').split(',').map(s => s.trim().replace(/^'|'$/g, '')).filter(Boolean)).join(', ')}</td>
          <td>${typeof raw === 'object' ? raw.fk || '' : (String(raw).match(/fk (\w+)/i)?.[1] || '')}</td>
          <td class="semantic"><code>${sem.path}</code> ${sem.aligned ? '🌐' : ''} ${sem.nodeKind}${sem.lang ? ' · lang' : ''}</td>
        </tr>`;
      }).join('');
      return `<table><thead><tr>
        <th>${t('fiche.col.field')}</th><th>${t('fiche.col.type')}</th><th>${t('fiche.col.cardinality')}</th>
        <th>${t('fiche.col.values')}</th><th>${t('fiche.col.fk')}</th><th>${t('fiche.col.semantic')}</th>
      </tr></thead><tbody>${rows}</tbody></table>`;
    };

    // rev 4.11: technical artefacts are NOT tabs anymore — folded under "Advanced" at the
    // bottom, with plain-language labels (read-only, R2.3: never presented as editable)
    const adv = document.createElement('div');
    const dContract = document.createElement('details'); dContract.className = 'fold';
    const cSum = document.createElement('summary'); cSum.textContent = t('fiche.advanced.contract');
    const cHint = document.createElement('p'); cHint.className = 'hint'; cHint.textContent = t('fiche.advanced.contractHint');
    const cBody = document.createElement('div');
    cBody.innerHTML = this._contract.error
      ? `<p>${this._contract.error}</p>`
      : `<p>${t('fiche.contract.hash')}: <code>${this._contract.etag || ''}</code></p><pre class="turtle">${this.escape(this._contract.turtle)}</pre>`;
    dContract.append(cSum, cHint, cBody);
    const dJson = document.createElement('details'); dJson.className = 'fold';
    const jSum = document.createElement('summary'); jSum.textContent = t('fiche.advanced.json');
    const jHint = document.createElement('p'); jHint.className = 'hint'; jHint.textContent = t('fiche.advanced.jsonHint');
    const jBody = document.createElement('pre'); jBody.className = 'json';
    jBody.textContent = JSON.stringify(this._frag, null, 2);
    dJson.append(jSum, jHint, jBody);
    adv.append(dContract, dJson);
    wrap.append(back, head, sub, stats, h3, panel, adv);
    this.append(wrap);
    if (td && current) panel.innerHTML = overview(current);
  }

  escape(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
}

customElements.define('model-card', ModelCard);
