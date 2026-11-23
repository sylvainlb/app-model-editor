// api.test.js — URL building + error mapping of the API client, with a mock fetch
import test from 'node:test';
import assert from 'node:assert';
import { createApi, ApiError } from '../src/api.js';

function mockFetch(routes) {
  const calls = [];
  const fn = async (url, opts = {}) => {
    calls.push({ url, opts });
    const u = new URL(url);
    const key = `${opts.method || 'GET'} ${u.pathname}`;
    const r = routes[key];
    if (!r) return { ok: false, status: 404, statusText: 'Not Found', json: async () => ({ code: 'not_found', message: 'nope' }) };
    return {
      ok: r.ok ?? true, status: r.status ?? 200,
      headers: { get: h => (r.headers || {})[h] ?? null },
      text: async () => r.text || '',
      json: async () => (typeof r.body === 'string' ? JSON.parse(r.body) : r.body)
    };
  };
  fn.calls = calls;
  return fn;
}

test('endpoints map to the ext/shacl contract (F3.2/F3.5/F3.6/F4.1)', async () => {
  const f = mockFetch({
    'GET /shapes/': { body: { sources: [] } },
    'GET /shapes': { text: '@prefix sh: …', headers: { ETag: 'W/"abc"' } },
    'GET /fragment': { body: { kind: 'core', model: { tables: {} } } },
    'GET /apps/flotte/shapes': { text: 'TURTLE', headers: { ETag: 'W/"def"' } },
    'GET /apps/flotte/fragment': { body: { slug: 'flotte', model: {} } },
    'POST /apps/flotte/validate': { body: { 'sh:conforms': true } },
    'POST /apps/flotte/vehicules/validate': { body: { 'sh:conforms': false } },
    'POST /admin/apps': { status: 201, body: { slug: 'x', state: 'installed' } }
  });
  const api = createApi({ base: 'https://pod.example/', token: 'tok', fetchImpl: f });
  await api.index();
  const c = await api.coreContract();
  assert.strictEqual(c.turtle, '@prefix sh: …');
  assert.strictEqual(c.etag, 'W/"abc"');
  await api.coreFragment();
  const pc = await api.contract('flotte');
  assert.strictEqual(pc.turtle, 'TURTLE');
  await api.fragment('flotte');
  const rep = await api.validate('flotte', null, { '@graph': [] });
  assert.strictEqual(rep['sh:conforms'], true);
  await api.validate('flotte', 'vehicules', {});
  await api.installPackage({ slug: 'x', version: '1.0.0', model_fragment: { tables: {} } });
  const paths = f.calls.map(c => `${c.opts.method || 'GET'} ${new URL(c.url).pathname}`);
  assert.deepStrictEqual(paths, [
    'GET /shapes/', 'GET /shapes', 'GET /fragment',
    'GET /apps/flotte/shapes', 'GET /apps/flotte/fragment',
    'POST /apps/flotte/validate', 'POST /apps/flotte/vehicules/validate', 'POST /admin/apps'
  ]);
  // fetchImpl injected (sibStore.fetchAuthn in the host app) → auth delegated, no header added
  assert.strictEqual(f.calls[0].opts.headers.Authorization, undefined);
  assert.ok(f.calls[0].url.startsWith('https://pod.example/shapes/'));
});

test('without fetcher: Bearer token header is added', async () => {
  const realFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => { calls.push({ url, init }); return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({}), text: async () => '' }; };
  try {
    const api = createApi({ base: 'https://pod.example/', token: 'tok' });
    await api.index();
    assert.strictEqual(calls[0].init.headers.Authorization, 'Bearer tok');
  } finally { globalThis.fetch = realFetch; }
});

test('dspace:Error body → ApiError with code (422 schema_violation etc.)', async () => {
  const f = mockFetch({
    'POST /admin/apps': { ok: false, status: 422, body: JSON.stringify({ code: 'schema_violation', message: 'bad fragment' }) }
  });
  const api = createApi({ base: 'https://pod.example/', token: 't', fetchImpl: f });
  await assert.rejects(() => api.installPackage({}), (e) => {
    assert.ok(e instanceof ApiError);
    assert.strictEqual(e.status, 422);
    assert.strictEqual(e.code, 'schema_violation');
    return true;
  });
});
