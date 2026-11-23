// ai.js — J7 assistant client (NL2fragment + align proposals). The LLM inference itself lives on
// the chantier 5 stack (J15) — here we only call a configurable endpoint and GUARDRAIL the output:
// any proposed fragment is validated against annexe A v0.4 BEFORE being proposed, and every
// proposal goes through the arbitration journal (accepted/refused, never silent — C11, R2.4).
// Pure/testable with an injected fetch.
import { validateFragment } from './schema.js';

export async function askAssistant({ endpoint, prompt, context, fetchImpl }) {
  const doFetch = fetchImpl || ((...a) => fetch(...a));
  if (!endpoint) throw new Error('no assistant endpoint configured (?ai=<url> or localStorage app-model-editor:ai)');
  const res = await doFetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, context }) // context = real fragment + real contract (R2.4)
  });
  if (!res.ok) throw new Error('assistant HTTP ' + res.status);
  const out = await res.json();
  const proposals = [];
  if (out.fragment) {
    // NL2fragment: the proposed draft must be schema-valid before insertion (parcours B)
    const v = validateFragment(out.fragment);
    proposals.push(v.ok
      ? { kind: 'nl2fragment', summary: out.summary || 'proposed fragment', payload: { fragment: out.fragment }, valid: true }
      : { kind: 'nl2fragment', summary: out.summary || 'proposed fragment', error: v.errors.map(e => `${e.path}: ${e.message}`).join('; '), valid: false });
  }
  for (const a of out.align_proposals || []) {
    proposals.push({ kind: 'align_proposal', summary: `align ${a.table}.${a.field} → ${a.value}`, payload: { table: a.table, field: a.field, key: 'align', value: a.value }, valid: true });
  }
  return { proposals };
}
