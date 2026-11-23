// ai-assistant.js — J7 panel: NL2fragment + align proposals from the chantier-5 IA stack.
// The conversation NEVER hides the artefacts (R2.4): the real fragment and the real compiled
// contract stay visible; proposals land in the arbitration journal as pending cards and are
// applied to the draft only on explicit accept (C11).
import { askAssistant } from '../lib/ai.js';
import { createJournal } from '../lib/arbitration.js';
import { validateFragment } from '../lib/schema.js';

export class AiAssistant extends HTMLElement {
  set source(v) { this._source = v; }
  get source() { return this._source; }

  connectedCallback() { this._journal = createJournal(localStorage); this.render(); }

  async render() {
    const endpoint = new URLSearchParams(location.search).get('ai') || localStorage.getItem('app-model-editor:ai') || '';
    this.innerHTML = `<h3>IA assistant (chantier 5)</h3>
      <p><input id="q" size="60" placeholder="describe the model you need…"> <button id="go">ask</button></p>
      <div id="conv"></div>`;
    const conv = this.querySelector('#conv');
    this.querySelector('#go').onclick = async () => {
      const q = this.querySelector('#q').value;
      conv.innerHTML += `<p><b>you:</b> ${q}</p><p>thinking…</p>`;
      try {
        const { proposals } = await askAssistant({
          endpoint, prompt: q,
          context: { source: this._source, fragment: this._fragment || null } // real artefacts in context (R2.4)
        });
        conv.innerHTML = conv.innerHTML.replace('<p>thinking…</p>', '');
        for (const p of proposals) {
          const card = document.createElement('div');
          card.className = 'proposal';
          if (!p.valid) {
            card.innerHTML = `<span>❌ ${p.summary} — rejected (schema): ${p.error}</span>`;
          } else {
            const e = this._journal.propose({ kind: p.kind, summary: p.summary, payload: p.payload });
            card.innerHTML = `<span>🌐 ${p.summary} (pending arbitration)</span>
              <button data-a>accept</button> <button data-r>refuse</button>`;
            card.querySelector('[data-a]').onclick = () => { this._journal.decide(e.id, 'accepted'); this.dispatchEvent(new CustomEvent('proposal-accepted', { detail: e, bubbles: true })); card.innerHTML = '<span>✅ accepted</span>'; };
            card.querySelector('[data-r]').onclick = () => { this._journal.decide(e.id, 'refused'); card.innerHTML = '<span>🚫 refused — never applied (C11)</span>'; };
          }
          conv.appendChild(card);
        }
        if (!proposals.length) conv.innerHTML += '<p>no proposal</p>';
      } catch (e) {
        conv.innerHTML += `<p class="ko">${e.message}</p>`;
      }
    };
  }
}

customElements.define('ai-assistant', AiAssistant);
