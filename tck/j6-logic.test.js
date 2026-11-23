// j6-logic.test.js — pure logic of écrans 3–5: annexe A v0.4 client validation, diff, arbitration (C11)
import test from 'node:test';
import assert from 'node:assert';
import { validateFragment, RESERVED_TABLES } from '../src/lib/schema.js';
import { diffLines, diffStats, canonicalJson } from '../src/lib/diff.js';
import { createJournal, applyAcceptedProposal } from '../src/lib/arbitration.js';

const base = () => ({
  tables: {
    vehicules: {
      pk: 'id', published: true,
      fields: {
        id: { type: 'bigint', serial: true },
        immatriculation: { type: 'text', not_null: true },
        created_by: { type: 'bigint', fk: 'users' }
      }
    }
  }
});

test('schema.js: valid v0.4 fragment with semantic keys passes', () => {
  const f = base();
  f.supersedes = 'old_app@1.0.0';
  f.tables.vehicules.align_class = 'schema:Vehicle';
  f.tables.vehicules.label_i18n = { en: 'Vehicle', fr: 'Véhicule' };
  f.tables.vehicules.contract_exclude = ['immatriculation'];
  f.tables.vehicules.fields.immatriculation.align = 'dcterms:identifier';
  f.tables.vehicules.fields.immatriculation.lang = true;
  f.tables.vehicules.fields.immatriculation.label_i18n = { en: 'Plate' };
  f.tables.vehicules.fields.created_by.node_kind = 'iri';
  const v = validateFragment(f);
  assert.strictEqual(v.ok, true, JSON.stringify(v.errors));
});

test('schema.js: reserved table names + bad keys + missing pivot en rejected', () => {
  for (const name of RESERVED_TABLES) {
    const f = { tables: { [name]: base().tables.vehicules } };
    assert.ok(!validateFragment(f).ok, name);
  }
  const f1 = base(); f1.tables.vehicules.fields.id.bogus = 1;
  assert.ok(!validateFragment(f1).ok);
  const f2 = base(); f2.tables.vehicules.label_i18n = { fr: 'x' };
  assert.ok(!validateFragment(f2).ok); // pivot en mandatory (R1.1)
  const f3 = base(); f3.supersedes = 'Bad@1^2';
  assert.ok(!validateFragment(f3).ok);
});

test('diff.js: line diff + stats + canonicalJson stable', () => {
  const d = diffLines('a\nb\nc', 'a\nx\nc');
  assert.deepStrictEqual(d.map(x => x.type + ':' + x.line), ['same:a', 'del:b', 'add:x', 'same:c']);
  assert.deepStrictEqual(diffStats('a\nb', 'a\nb\nc'), { added: 1, removed: 0, same: 2 });
  assert.strictEqual(canonicalJson({ b: 1, a: { y: 2, x: 1 } }), canonicalJson({ a: { x: 1, y: 2 }, b: 1 }));
});

test('arbitration (C11): refused/pending proposals never modify the fragment; accepted ones do', () => {
  const mem = new Map();
  const storage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const j = createJournal(storage);
  const f = base();
  const e = j.propose({ kind: 'align_proposal', summary: 'align vehicules.immatriculation', payload: { table: 'vehicules', field: 'immatriculation', key: 'align', value: 'dcterms:identifier' } });
  // pending → applyAcceptedProposal throws
  assert.throws(() => applyAcceptedProposal(f, e), /accepted/);
  j.decide(e.id, 'refused');
  assert.throws(() => applyAcceptedProposal(f, j.list()[0]), /accepted/);
  assert.deepStrictEqual(f.tables.vehicules.fields.immatriculation, { type: 'text', not_null: true }); // untouched
  // journal consultable (C11)
  assert.strictEqual(j.list()[0].status, 'refused');
  // accepted → applies
  const e2 = j.propose({ kind: 'align_proposal', summary: 'x', payload: { table: 'vehicules', field: 'immatriculation', key: 'align', value: 'dcterms:identifier' } });
  j.decide(e2.id, 'accepted');
  const f2 = applyAcceptedProposal(f, j.list().find(x => x.id === e2.id));
  assert.strictEqual(f2.tables.vehicules.fields.immatriculation.align, 'dcterms:identifier');
});
