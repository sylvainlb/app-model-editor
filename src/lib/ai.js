// ai.js — J7 assistant client (NL2fragment + align proposals). J18 (rev spec chantier 4/5) :
// the LLM inference lives ONLY on the chantier 5 stack — askAssistantViaPile goes through
// POST /ai/run with the embedded system component nl2fragment.component.json (one call layer,
// F7.4). GUARDRAIL unchanged: any proposed fragment is validated against annexe A v0.4 BEFORE
// being proposed, and every proposal goes through the arbitration journal (C11, R2.4).
// Pure/testable with an injected fetch.
import { validateFragment } from './schema.js';
import NL2FRAGMENT from './nl2fragment.component.json' with { type: 'json' };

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

// askAssistantViaPile — J18 : NL2fragment via la pile IA (POST /ai/run), une seule couche
// d'appel. The request (prompt + real fragment, R2.4) is posted as an ai_drafts resource,
// the system component runs on it (perResource, texte -> app:response), and the proposal is
// read back from the patched resource (annexe C: the 200 body never carries raw model output).
export async function askAssistantViaPile({ base, token, prompt, context, locale = 'en', model, fetchImpl }) {
  const doFetch = fetchImpl || ((...a) => fetch(...a));
  const root = base.replace(/\/?$/, '');
  const headers = { 'Content-Type': 'application/ld+json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const component = { ...NL2FRAGMENT, 'cmp:model': model || NL2FRAGMENT['cmp:model'] };

  // 1. contexte réel publié en brouillon IA (table ai_drafts du déploiement)
  const draftRes = await doFetch(root + '/ai_drafts/', {
    method: 'POST', headers,
    body: JSON.stringify({ 'app:request': JSON.stringify({ prompt, context }) })
  });
  if (!draftRes.ok) throw new Error('ai_drafts POST HTTP ' + draftRes.status);
  const source = draftRes.headers.get('Location') || (root + '/ai_drafts/' + encodeURIComponent(prompt.slice(0, 16)));

  // 2. exécution via la pile — composant en brouillon = exécution de test (annexe C)
  const runRes = await doFetch(root + '/ai/run', {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ componentDraft: component, source, locale })
  });
  if (!runRes.ok) {
    let code = 'http_' + runRes.status, message = runRes.statusText;
    try { const e = await runRes.json(); if (e?.error) { code = e.error.code; message = e.error.message; } } catch { /* */ }
    throw new Error(`ai/run ${runRes.status} ${code}: ${message}`);
  }

  // 3. relecture de la proposition écrite (PATCH app:response sur la ressource source)
  const docRes = await doFetch(source, { headers: { ...headers, Accept: 'application/ld+json' } });
  const doc = await docRes.json();
  const responseKey = Object.keys(doc).find(k => k.endsWith('#response'));
  const text = responseKey ? doc[responseKey] : null;
  if (!text) throw new Error('no app:response written by the AI stack');
  const out = JSON.parse(text);

  const proposals = [];
  if (out.fragment) {
    const v = validateFragment(out.fragment);
    proposals.push(v.ok
      ? { kind: 'nl2fragment', summary: out.summary || 'proposed fragment', payload: { fragment: out.fragment }, valid: true }
      : { kind: 'nl2fragment', summary: out.summary || 'proposed fragment', error: v.errors.map(e => `${e.path}: ${e.message}`).join('; '), valid: false });
  }
  for (const a of out.align_proposals || []) {
    proposals.push({ kind: 'align_proposal', summary: `align ${a.table}.${a.field} → ${a.value}`, payload: { table: a.table, field: a.field, key: 'align', value: a.value }, valid: true });
  }
  return { proposals, source };
}
