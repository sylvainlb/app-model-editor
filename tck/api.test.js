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
    'GET /apps/fleet/shapes': { text: 'TURTLE', headers: { ETag: 'W/"def"' } },
    'GET /apps/fleet/fragment': { body: { slug: 'fleet', model: {} } },
    'POST /apps/fleet/validate': { body: { 'sh:conforms': true } },
    'POST /apps/fleet/vehicles/validate': { body: { 'sh:conforms': false } },
    'POST /admin/apps': { status: 201, body: { slug: 'x', state: 'installed' } }
  });
  const api = createApi({ base: 'https://pod.example/', token: 'tok', fetchImpl: f });
  await api.index();
  const c = await api.coreContract();
  assert.strictEqual(c.turtle, '@prefix sh: …');
  assert.strictEqual(c.etag, 'W/"abc"');
  await api.coreFragment();
  const pc = await api.contract('fleet');
  assert.strictEqual(pc.turtle, 'TURTLE');
  await api.fragment('fleet');
  const rep = await api.validate('fleet', null, { '@graph': [] });
  assert.strictEqual(rep['sh:conforms'], true);
  await api.validate('fleet', 'vehicles', {});
  await api.installPackage({ slug: 'x', version: '1.0.0', model_fragment: { tables: {} } });
  const paths = f.calls.map(c => `${c.opts.method || 'GET'} ${new URL(c.url).pathname}`);
  assert.deepStrictEqual(paths, [
    'GET /shapes/', 'GET /shapes', 'GET /fragment',
    'GET /apps/fleet/shapes', 'GET /apps/fleet/fragment',
    'POST /apps/fleet/validate', 'POST /apps/fleet/vehicles/validate', 'POST /admin/apps'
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

test('POST /admin/model — publishCoreModel sends If-Match + { model } and maps errors (409/403/422)', async () => {
  const f = mockFetch({
    'POST /admin/model': { status: 200, body: { hash: 'abc123', contract: { agreement_id: 'agr-core-model-abc', signature: 'sig', creates: ['sites'], alters: ['buildings.area_m2'] } } },
    'GET /admin/model': { ok: false, status: 405, body: JSON.stringify({ code: 'MethodNotAllowed', message: 'GET not allowed' }) },
    'GET /fragment': { body: { kind: 'core', fragmentHash: 'abc123', model: { tables: {} } } }
  });
  const api = createApi({ base: 'https://pod.example/', token: 'tok-admin', fetchImpl: f });
  const frag = await api.coreFragment();
  const res = await api.publishCoreModel({ hash: frag.fragmentHash, model: { tables: { buildings: {} } } });
  assert.strictEqual(res.hash, 'abc123');
  assert.deepStrictEqual(res.contract.creates, ['sites']);
  const post = f.calls.find(c => c.opts.method === 'POST' && new URL(c.url).pathname === '/admin/model');
  assert.strictEqual(post.opts.headers['If-Match'], '"abc123"', 'If-Match = quoted fragmentHash from GET /fragment');
  assert.deepStrictEqual(JSON.parse(post.opts.body), { model: { tables: { buildings: {} } } }, 'body = { model } only');
  assert.strictEqual(post.opts.headers.Authorization, undefined, 'fetchImpl injected → auth delegated to it');
  // feature-detect: 405 → channel present
  assert.strictEqual(await api.adminModelAvailable(), true);
});

test('adminModelAvailable — 404 means channel absent (fallback = download model.json)', async () => {
  const f404 = mockFetch({}); // every route 404
  const api404 = createApi({ base: 'https://pod.example/', token: 't', fetchImpl: f404 });
  assert.strictEqual(await api404.adminModelAvailable(), false);
  const f403 = mockFetch({ 'GET /admin/model': { ok: false, status: 403, body: JSON.stringify({ code: 'Forbidden', message: 'admin role required' }) } });
  const api403 = createApi({ base: 'https://pod.example/', token: 't-alice', fetchImpl: f403 });
  assert.strictEqual(await api403.adminModelAvailable(), true, '403 (alice) still proves the channel exists');
  // error mapping of publishCoreModel
  const f409 = mockFetch({ 'POST /admin/model': { ok: false, status: 409, body: JSON.stringify({ code: 'Conflict', message: 'If-Match stale' }) } });
  const api409 = createApi({ base: 'https://pod.example/', token: 't', fetchImpl: f409 });
  await assert.rejects(() => api409.publishCoreModel({ hash: 'old', model: {} }),
    e => e instanceof ApiError && e.status === 409 && e.code === 'Conflict');
});
