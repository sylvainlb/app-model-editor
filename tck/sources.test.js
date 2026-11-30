// sources.test.js — rev 4.32 + rev 4.33: the data-servers list of the 'sources' view
// (screen 0, /data-sources): local pod + manually-added servers (localStorage, rev 4.33).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STORAGE_KEY, serversFromBase, loadExtraSources, saveExtraSources, addSource, removeSource
} from '../src/lib/servers.js';

// in-memory localStorage stand-in
function fakeStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), _m: m };
}

test('rev 4.32 — v1: a single data server, the local pod (URL = base of the component)', () => {
  const servers = serversFromBase('https://api.example.com/');
  assert.equal(servers.length, 1);
  assert.deepStrictEqual(servers[0], {
    id: 'local', name: 'api.example.com', url: 'https://api.example.com/', local: true
  });
});

test('rev 4.32 — the pod name is the host of the base URL; local dev keeps a readable name', () => {
  assert.equal(serversFromBase('http://localhost/')[0].name, 'localhost');
  assert.equal(serversFromBase('http://localhost:1880/')[0].name, 'localhost:1880');
  const s = serversFromBase('');
  assert.equal(s.length, 1);
  assert.equal(s[0].local, true);
  assert.equal(s[0].id, 'local');
});

test('rev 4.33 — serversFromBase merges manually-added servers after the local pod', () => {
  const extra = [{ id: 'partner.demo', name: 'Partner', url: 'https://partner.demo/', local: false }];
  const all = serversFromBase('https://pod-a.example/', { extra });
  assert.equal(all.length, 2);
  assert.deepStrictEqual(all[0].id, 'local');
  assert.deepStrictEqual(all[1], extra[0]);
  // a bogus extra with id 'local' is filtered out (the local pod is never overridden)
  const all2 = serversFromBase('https://pod-a.example/', { extra: [{ id: 'local', url: 'https://evil/' }] });
  assert.equal(all2.length, 1);
});

test('rev 4.33 — addSource: absolute http(s) URL required, id = host, name defaults to host', () => {
  const st = fakeStorage();
  const local = serversFromBase('https://pod-a.example/');
  assert.deepEqual(addSource(local, { url: 'not-a-url' }, st).errors, ['url_invalid']);
  assert.deepEqual(addSource(local, { url: 'ftp://x.example/' }, st).errors, ['url_not_http']);
  const r = addSource(local, { name: '', url: 'https://partner.demo/base/path' }, st);
  assert.equal(r.ok, true);
  assert.deepStrictEqual(r.source, { id: 'partner.demo', name: 'partner.demo', url: 'https://partner.demo/', local: false });
  // persisted in localStorage under STORAGE_KEY, extras only (never the local pod)
  assert.deepEqual(loadExtraSources(st), [r.source]);
  assert.ok(st._m.get(STORAGE_KEY).includes('partner.demo'));
  // named entry keeps the name
  const r2 = addSource(r.sources, { name: 'Partner HQ', url: 'https://hq.example.com/' }, st);
  assert.equal(r2.source.name, 'Partner HQ');
  assert.equal(loadExtraSources(st).length, 2);
});

test('rev 4.33 — addSource rejects duplicates (host already listed, local pod included)', () => {
  const st = fakeStorage();
  const local = serversFromBase('https://pod-a.example/');
  const r = addSource(local, { url: 'https://partner.demo/' }, st);
  assert.equal(r.ok, true);
  const dup = addSource(r.sources, { url: 'https://partner.demo/other/' }, st);
  assert.equal(dup.ok, false);
  assert.deepEqual(dup.errors, ['duplicate']);
  // the local pod's own host cannot be re-added as a remote source
  const self = addSource(r.sources, { url: 'https://pod-a.example/' }, st);
  assert.equal(self.ok, false);
  assert.deepEqual(self.errors, ['duplicate']);
});

test('rev 4.33 — removeSource drops the entry and persists; local pod is not removable', () => {
  const st = fakeStorage();
  let all = serversFromBase('https://pod-a.example/');
  all = addSource(all, { url: 'https://partner.demo/' }, st).sources;
  all = removeSource(all, 'partner.demo', st);
  assert.equal(all.length, 1);
  assert.equal(all[0].id, 'local');
  assert.deepEqual(loadExtraSources(st), []);
  // removing 'local' is a no-op on the list shape (the local pod always stays)
  const all2 = removeSource(all, 'local', st);
  assert.equal(all2.some((s) => s.id === 'local'), true);
});

test('rev 4.33 — loadExtraSources tolerates a corrupted storage', () => {
  const st = fakeStorage();
  st.setItem(STORAGE_KEY, '{oops');
  assert.deepEqual(loadExtraSources(st), []);
  st.setItem(STORAGE_KEY, '{"a":1}');
  assert.deepEqual(loadExtraSources(st), []);
  assert.deepEqual(loadExtraSources(fakeStorage()), []);
  assert.deepEqual(saveExtraSources([{ id: 'x', url: 'https://x/' }], null) ?? loadExtraSources(null), []);
});

test('rev 4.32 — federated target shape (E8/J19): extra entries are plain data, same format', () => {
  // the view renders serversFromBase() + later remote entries identically: { id, name, url, local:false }
  const local = serversFromBase('https://pod-a.example/');
  const federated = { id: 'pod-b', name: 'pod-b.example', url: 'https://pod-b.example/', local: false };
  const all = [...local, federated];
  assert.equal(all.length, 2);
  assert.equal(all[1].local, false, 'badge "federated" when local is false');
});
