// publish-core.test.js — pure helpers of the screen 5 core "Publish" button (POST /admin/model).
import test from 'node:test';
import assert from 'node:assert';
import { canalPresent, corePublishErrorKey, corePublishBody } from '../src/lib/publish-core.js';
import { ApiError } from '../src/api.js';

test('canalPresent: any status ≠ 404 = channel present (401/403/405), 404 = absent, network error = absent', () => {
  assert.strictEqual(canalPresent(401), true);
  assert.strictEqual(canalPresent(403), true);
  assert.strictEqual(canalPresent(405), true);
  assert.strictEqual(canalPresent(404), false);
  assert.strictEqual(canalPresent(new ApiError(500, 'x', 'y')), false);
  assert.strictEqual(canalPresent(undefined), false);
});

test('corePublishErrorKey: 409 → reload message, 403 → admin-role message, 422 → non-additive, else generic', () => {
  assert.strictEqual(corePublishErrorKey(409), 'pub.core.409');
  assert.strictEqual(corePublishErrorKey(403), 'pub.core.403');
  assert.strictEqual(corePublishErrorKey(422), 'pub.core.422');
  assert.strictEqual(corePublishErrorKey(428), 'pub.core.428');
  assert.strictEqual(corePublishErrorKey(500), 'pub.core.ko');
});

test('corePublishBody: body = { model } only, fragment passed through untouched', () => {
  const frag = { tables: { buildings: { pk: 'id', fields: { id: { type: 'bigint', serial: true } } } } };
  assert.deepStrictEqual(corePublishBody(frag), { model: frag });
});
