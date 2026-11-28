// router.test.js — internal navigation state of <app-model-editor> (embedded component)
import test from 'node:test';
import assert from 'node:assert';
import { initialState, nextView, VIEWS } from '../src/lib/router.js';

test('navigation: gallery → card(source) → edit/test/publish → gallery', () => {
  let s = initialState;
  assert.deepStrictEqual(s, { view: 'gallery', source: null });
  s = nextView(s, { view: 'card', source: 'fleet' });
  assert.deepStrictEqual(s, { view: 'card', source: 'fleet' });
  s = nextView(s, { view: 'edit' });
  assert.deepStrictEqual(s, { view: 'edit', source: 'fleet' }); // source kept
  s = nextView(s, { view: 'publish' });
  assert.deepStrictEqual(s, { view: 'publish', source: 'fleet' });
  s = nextView(s, { view: 'gallery' });
  assert.deepStrictEqual(s, { view: 'gallery', source: null });
});

test('unknown views ignored; all VIEWS reachable', () => {
  let s = initialState;
  s = nextView(s, { view: 'nope' });
  assert.strictEqual(s.view, 'gallery');
  for (const v of VIEWS) assert.strictEqual(nextView(s, { view: v }).view, v);
});
