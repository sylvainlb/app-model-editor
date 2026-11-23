// model-card.js — écran 2 (fiche de modèle, J5, read-only): tables as tabs, fields table with
// type / cardinality / closed values / FK / semantic column; "contract" tab shows the compiled
// SHACL in Turtle, read-only, with its hash (R2.3); "JSON source" tab = expert view of the
// fragment (F3.5). Editing is J6 (écrans 3–5) — nothing here mutates anything.
import { isServiceField, semanticOf, physicalTable, nsIri } from '../lib/profile.js';

export class ModelCard extends HTMLElement {
  set source(v) { this._source = v; if (this.isConnected) this.load(); }
  get source() { return this._source; }

  connectedCallback() { this.load(); }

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
    const slug = this._source === 'core' ? null : this._source;
    const base = this.apiBase || '';
    const tables = Object.keys(this._frag.tables || {});
    this.innerHTML = '';
    const back = document.createElement('button');
    back.textContent = '← ' + t('common.back');
    back.onclick = () => this.dispatchEvent(new CustomEvent('navigate', { detail: { view: 'gallery' }, bubbles: true }));
    const h2 = document.createElement('h2');
    h2.textContent = slug || t('state.core');
    const tabs = document.createElement('div');
    tabs.className = 'tabs';
    const panel = document.createElement('div');
    const showTable = (table) => {
      tabs.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.t === table));
      const td = this._frag.tables[table];
      const rows = Object.entries(td.fields || {}).map(([name, f]) => {
        const sem = semanticOf(f, base, slug, table, name);
        const service = isServiceField(name, td);
        return `<tr class="${service ? 'service' : ''}">
          <td>${name}${service ? ' 🔒' : ''}</td>
          <td>${f.type}${f.serial ? ' (serial)' : ''}</td>
          <td>${f.not_null ? t('fiche.required') : t('fiche.optional')}</td>
          <td>${(f.check_in || []).join(', ')}</td>
          <td>${f.fk || ''}</td>
          <td class="semantic">
            <code>${sem.path}</code> ${sem.aligned ? '🌐 ' + t('fiche.semantic.aligned') : t('fiche.semantic.local')}<br>
            ${t('fiche.semantic.kind')}: ${sem.nodeKind}${sem.lang ? ' · ' + t('fiche.semantic.lang') : ''}<br>
            ${t('fiche.semantic.label')}: ${sem.label}
          </td>
        </tr>`;
      }).join('');
      panel.innerHTML = `<table><thead><tr>
        <th>${t('fiche.col.field')}</th><th>${t('fiche.col.type')}</th><th>${t('fiche.col.cardinality')}</th>
        <th>${t('fiche.col.values')}</th><th>${t('fiche.col.fk')}</th><th>${t('fiche.col.semantic')}</th>
      </tr></thead><tbody>${rows}</tbody></table>`;
    };
    for (const tb of tables) {
      const b = document.createElement('button');
      b.textContent = tb; b.dataset.t = tb;
      b.onclick = () => showTable(tb);
      tabs.appendChild(b);
    }
    const contractBtn = document.createElement('button');
    contractBtn.textContent = t('fiche.tabs.contract');
    contractBtn.onclick = () => {
      tabs.querySelectorAll('button').forEach(x => x.classList.remove('active'));
      contractBtn.classList.add('active');
      panel.innerHTML = this._contract.error
        ? `<p>${this._contract.error}</p>`
        : `<p>${t('fiche.contract.hash')}: <code>${this._contract.etag || ''}</code></p><pre class="turtle">${this.escape(this._contract.turtle)}</pre>`;
    };
    const jsonBtn = document.createElement('button');
    jsonBtn.textContent = t('fiche.tabs.expert');
    jsonBtn.onclick = () => {
      tabs.querySelectorAll('button').forEach(x => x.classList.remove('active'));
      jsonBtn.classList.add('active');
      panel.innerHTML = `<pre class="json">${this.escape(JSON.stringify(this._frag, null, 2))}</pre>`;
    };
    tabs.append(contractBtn, jsonBtn);
    this.append(back, h2, tabs, panel);
    if (tables.length) showTable(tables[0]);
    const actions = document.createElement('p');
    const nav = (view) => () => this.dispatchEvent(new CustomEvent('navigate', { detail: { view, source: this._source }, bubbles: true }));
    const bEdit = document.createElement('button'); bEdit.textContent = 'Edit semantic profile'; bEdit.onclick = nav('edit');
    const bTest = document.createElement('button'); bTest.textContent = 'Test zone'; bTest.onclick = nav('test');
    const bPub = document.createElement('button'); bPub.textContent = 'Publish'; bPub.onclick = nav('publish');
    actions.append(bEdit, ' · ', bTest, ' · ', bPub);
    this.appendChild(actions);
  }

  escape(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
}

customElements.define('model-card', ModelCard);
