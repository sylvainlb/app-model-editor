// profile.test.js — pure logic of the editor (node --test tck/)
import test from 'node:test';
import assert from 'node:assert';
import { coverage, isAnnotated, isServiceField, physicalTable, nsIri, supersededSlugs, stateLabel } from '../src/lib/profile.js';

const fragment = {
  supersedes: 'old@1.0.0',
  tables: {
    vehicules: {
      pk: 'id',
      contract_exclude: ['internal_note'],
      fields: {
        id: { type: 'bigint', serial: true },
        created_at: { type: 'timestamptz' },
        immatriculation: { type: 'text', not_null: true },               // not annotated
        description: { type: 'text', lang: true, align: 'dcterms:description' }, // annotated
        created_by: { type: 'bigint', fk: 'users', node_kind: 'iri' },    // annotated
        internal_note: { type: 'text' }                                   // excluded
      }
    }
  }
};

test('coverage counts non-service, non-excluded fields only', () => {
  const c = coverage(fragment);
  assert.strictEqual(c.total, 3);            // immatriculation, description, created_by
  assert.strictEqual(c.annotated, 2);        // description + created_by
  assert.ok(Math.abs(c.ratio - 2 / 3) < 1e-9);
});

test('isServiceField: service columns + contract_exclude (R1.4)', () => {
  const t = fragment.tables.vehicules;
  assert.ok(isServiceField('id', t));
  assert.ok(isServiceField('created_at', t));
  assert.ok(isServiceField('internal_note', t));
  assert.ok(!isServiceField('immatriculation', t));
});

test('isAnnotated: any semantic key counts', () => {
  assert.ok(!isAnnotated({ type: 'text' }));
  assert.ok(isAnnotated({ type: 'text', lang: true }));
  assert.ok(isAnnotated({ type: 'text', align: 'geo:lat' }));
  assert.ok(isAnnotated({ type: 'text', label_i18n: { en: 'X' } }));
  assert.ok(isAnnotated({ type: 'text', node_kind: 'iri' }));
});

test('R1.2: physical table name drives IRIs', () => {
  assert.strictEqual(physicalTable('flotte', 'vehicules'), 'store_flotte_vehicules');
  assert.strictEqual(physicalTable(null, 'tickets'), 'tickets');
  assert.strictEqual(
    nsIri('https://pod.example/', 'flotte', 'vehicules'),
    'https://pod.example/ns/app/store_flotte_vehicules#');
});

test('R1.6/C13: supersedes marks the old slug as replaced', () => {
  const sources = [
    { kind: 'package', slug: 'old', state: 'installed' },
    { kind: 'package', slug: 'new', state: 'installed', supersedes: 'old@1.0.0' }
  ];
  const replaced = supersededSlugs(sources);
  assert.deepStrictEqual([...replaced], ['old']);
  assert.strictEqual(stateLabel(sources[0], replaced), 'replaced');
  assert.strictEqual(stateLabel(sources[1], replaced), 'installed');
  assert.strictEqual(stateLabel({ kind: 'core' }, replaced), 'core');
});
