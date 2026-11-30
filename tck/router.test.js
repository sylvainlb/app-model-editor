// router.test.js — internal navigation state of <app-model-editor> (embedded component)
import test from 'node:test';
import assert from 'node:assert';
import { initialState, nextView, VIEWS, urlFor, stateFromUrl } from '../src/lib/router.js';

test('navigation: gallery → card(source) → edit/test/publish → gallery', () => {
  let s = initialState;
  assert.deepStrictEqual(s, { view: 'gallery', source: null, table: null });
  s = nextView(s, { view: 'card', source: 'fleet' });
  assert.deepStrictEqual(s, { view: 'card', source: 'fleet', table: null });
  s = nextView(s, { view: 'edit' });
  assert.deepStrictEqual(s, { view: 'edit', source: 'fleet', table: null }); // source kept
  s = nextView(s, { view: 'publish' });
  assert.deepStrictEqual(s, { view: 'publish', source: 'fleet', table: null });
  s = nextView(s, { view: 'gallery' });
  assert.deepStrictEqual(s, { view: 'gallery', source: null, table: null });
});

test('unknown views ignored; all VIEWS reachable', () => {
  let s = initialState;
  s = nextView(s, { view: 'nope' });
  assert.strictEqual(s.view, 'gallery');
  for (const v of VIEWS) assert.strictEqual(nextView(s, { view: v }).view, v);
});

test('rev 4.7 — the clicked table travels with the navigation (gallery card → fiche)', () => {
  let s = nextView(initialState, { view: 'card', source: 'core', table: 'buildings' });
  assert.deepStrictEqual(s, { view: 'card', source: 'core', table: 'buildings' });
  s = nextView(s, { view: 'edit' }); // table kept across edit/test/publish
  assert.deepStrictEqual(s, { view: 'edit', source: 'core', table: 'buildings' });
  s = nextView(s, { view: 'gallery' }); // back to gallery resets table
  assert.deepStrictEqual(s, { view: 'gallery', source: null, table: null });
});

test('rev 4.7 — deep link: urlFor/stateFromUrl round-trip (?view=card&source=core&table=buildings)', () => {
  const s = { view: 'card', source: 'core', table: 'buildings' };
  const url = urlFor(s, '/model-registry');
  assert.equal(url, '/model-registry?view=card&source=core&table=buildings');
  assert.deepStrictEqual(stateFromUrl('?view=card&source=core&table=buildings'), s);
  // gallery → bare route, no query string
  assert.equal(urlFor(initialState, '/model-registry'), '/model-registry');
  assert.deepStrictEqual(stateFromUrl(''), initialState);
  assert.deepStrictEqual(stateFromUrl('?view=nope'), initialState);
  // package source + table
  const p = { view: 'card', source: 'shoes', table: 'shoe' };
  assert.deepStrictEqual(stateFromUrl('?view=card&source=shoes&table=shoe'), p);
});

test('rev 4.15 regression — table survives card → edit → back (back must NOT fall back to users)', () => {
  const s0 = { view: 'gallery', source: null, table: null };
  const s1 = nextView(s0, { view: 'card', source: 'core', table: 'buildings' });
  const s2 = nextView(s1, { view: 'edit', source: 'core', table: 'buildings' }); // card's Describe button carries table
  assert.equal(s2.table, 'buildings');
  const s3 = nextView(s2, { view: 'card', source: 'core', table: 'buildings' }); // back button carries table
  assert.equal(s3.view, 'card');
  assert.equal(s3.table, 'buildings', 'back returns to the SAME model, not the first table');
  // edit without explicit table keeps the current one (deep link / F5 safe)
  const s4 = nextView(s1, { view: 'edit', source: 'core' });
  assert.equal(s4.table, 'buildings');
  // card navigation without table resets to null (gallery flow always sends table though)
  assert.equal(nextView(s1, { view: 'card', source: 'core' }).table, null);
  // url round-trip keeps table
  assert.equal(stateFromUrl(new URL('http://x/model-registry' + urlFor(s3, '/model-registry')).search).table, 'buildings');
});

test('rev 4.32 — view source (data sources) carries a server id, deep link ?view=source&server=…', () => {
  let s = nextView(initialState, { view: 'source' });
  assert.deepStrictEqual(s, { view: 'source', source: null, table: null, server: null });
  s = nextView(s, { view: 'source', server: 'local' });
  assert.deepStrictEqual(s, { view: 'source', source: null, table: null, server: 'local' });
  // server kept when navigating within the view
  s = nextView(s, { view: 'source' });
  assert.equal(s.server, 'local');
  // urlFor/stateFromUrl round-trip on the /data-sources host route
  const url = urlFor(s, '/data-sources');
  assert.equal(url, '/data-sources?view=source&server=local');
  assert.deepStrictEqual(stateFromUrl('?view=source&server=local'), s);
  assert.deepStrictEqual(stateFromUrl('?view=source'), { view: 'source', source: null, table: null, server: null });
  // back to the list = server null, still a bare deep link
  assert.equal(urlFor(nextView(s, { view: 'source', server: null }), '/data-sources'), '/data-sources?view=source');
  // other views are untouched by the server param
  const c = nextView(s, { view: 'card', source: 'core', table: 'buildings' });
  assert.deepStrictEqual(c, { view: 'card', source: 'core', table: 'buildings' });
  assert.equal(urlFor(c, '/model-registry'), '/model-registry?view=card&source=core&table=buildings');
});
