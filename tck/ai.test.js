// ai.test.js — J7 guardrails: schema-invalid NL2fragment proposals are rejected before the
// journal; align proposals land pending; R2.4 context carries the real fragment.
import test from 'node:test';
import assert from 'node:assert';
import { askAssistant } from '../src/lib/ai.js';

test('NL2fragment: schema-invalid proposal is returned as invalid, never proposed', async () => {
  const fetchImpl = async () => ({ ok: true, json: async () => ({ fragment: { tables: { shapes: {} } }, summary: 'bad' }) });
  const { proposals } = await askAssistant({ endpoint: 'http://ai/', prompt: 'x', context: { fragment: null }, fetchImpl });
  assert.strictEqual(proposals[0].valid, false);
  assert.match(proposals[0].error, /reserved|pk|fields/);
});

test('NL2fragment valid + align proposals returned; context carries the real fragment (R2.4)', async () => {
  let seen;
  const fetchImpl = async (url, opts) => {
    seen = JSON.parse(opts.body);
    return {
      ok: true,
      json: async () => ({
        fragment: { tables: { t: { pk: 'id', fields: { id: { type: 'bigint', serial: true }, n: { type: 'text' } } } } },
        align_proposals: [{ table: 't', field: 'n', value: 'schema:name' }]
      })
    };
  };
  const realFragment = { tables: { real: { pk: 'id', fields: { id: { type: 'bigint', serial: true } } } } };
  const { proposals } = await askAssistant({ endpoint: 'http://ai/', prompt: 'a model', context: { fragment: realFragment }, fetchImpl });
  assert.deepStrictEqual(seen.context.fragment, realFragment);
  assert.strictEqual(proposals[0].valid, true);
  assert.strictEqual(proposals[1].payload.value, 'schema:name');
});

test('assistant HTTP error surfaces', async () => {
  const fetchImpl = async () => ({ ok: false, status: 503 });
  await assert.rejects(() => askAssistant({ endpoint: 'http://ai/', prompt: 'x', context: {}, fetchImpl }), /503/);
});
