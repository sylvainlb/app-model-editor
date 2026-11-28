// ai-pile.test.js — J18: NL2fragment goes through the AI stack (POST /ai/run), a single call
// layer (F7.4). The real context is posted as an ai_drafts draft (R2.4), the proposal is
// read back from the patched resource (annex C), schema guardrail before journal (C11).
import test from 'node:test';
import assert from 'node:assert';
import { askAssistantViaPile } from '../src/lib/ai.js';

function pileFetch({ fragment, runError } = {}) {
  const calls = [];
  const fetchImpl = async (url, opts = {}) => {
    calls.push({ url, body: opts.body ? JSON.parse(opts.body) : null, method: opts.method || 'GET' });
    if (url.endsWith('/ai_drafts/') && opts.method === 'POST') {
      return { ok: true, status: 201, headers: { get: () => 'https://pod/ai_drafts/r1' } };
    }
    if (url.endsWith('/ai/run')) {
      if (runError) return { ok: false, status: 422, json: async () => ({ error: { code: 'component_invalid', message: 'x' } }) };
      // the stack ran the embedded system component in draft (test)
      const c = JSON.parse(opts.body);
      assert.equal(c.componentDraft['@type'], 'cmp:AiComponent');
      assert.equal(c.componentDraft['cmp:outputField'], 'app:response');
      assert.equal(c.source, 'https://pod/ai_drafts/r1');
      return { ok: true, status: 200, json: async () => ({ patched: { resource: c.source, field: 'app:response' } }) };
    }
    if (url === 'https://pod/ai_drafts/r1') {
      return { ok: true, json: async () => ({ 'https://pod/ns/app/ai_drafts#response': JSON.stringify({
        fragment, summary: 'proposed', align_proposals: [{ table: 't', field: 'n', value: 'schema:name' }]
      }) }) };
    }
    throw new Error('unexpected ' + url);
  };
  return { fetchImpl, calls };
}

test('J18: one call layer — POST /ai/run with embedded NL2fragment component, proposal read back', async () => {
  const good = { tables: { t: { pk: 'id', fields: { id: { type: 'bigint', serial: true }, n: { type: 'text' } } } } };
  const { fetchImpl, calls } = pileFetch({ fragment: good });
  const realFragment = { tables: { real: { pk: 'id', fields: { id: { type: 'bigint', serial: true } } } } };
  const { proposals, source } = await askAssistantViaPile({
    base: 'https://pod/', token: 'T', prompt: 'a ticket model', context: { fragment: realFragment }, fetchImpl
  });
  // the real context was posted (R2.4)
  const post = calls.find(c => c.url.endsWith('/ai_drafts/'));
  assert.deepStrictEqual(JSON.parse(post.body['app:request']).context.fragment, realFragment);
  // a single AI call layer: /ai/run
  assert.ok(calls.some(c => c.url.endsWith('/ai/run') && c.method === 'POST'));
  assert.equal(source, 'https://pod/ai_drafts/r1');
  assert.strictEqual(proposals[0].valid, true);   // schema guardrail OK
  assert.strictEqual(proposals[1].kind, 'align_proposal');
});

test('J18: schema-invalid proposal returned invalid, never proposed (C11)', async () => {
  const { fetchImpl } = pileFetch({ fragment: { tables: { shapes: {} } } });
  const { proposals } = await askAssistantViaPile({ base: 'https://pod/', prompt: 'x', context: {}, fetchImpl });
  assert.strictEqual(proposals[0].valid, false);
});

test('J18: ai/run error surfaces with stable code (annex C)', async () => {
  const { fetchImpl } = pileFetch({ runError: true });
  await assert.rejects(
    () => askAssistantViaPile({ base: 'https://pod/', prompt: 'x', context: {}, fetchImpl }),
    /422 component_invalid/);
});
