// profile.test.js — pure logic of the editor (node --test tck/)
import test from 'node:test';
import assert from 'node:assert';
import { coverage, isAnnotated, isServiceField, physicalTable, nsIri, supersededSlugs, stateLabel, editableFields, editableTables, internalTableCount, addField, validateNewField, addTable, validateNewTable } from '../src/lib/profile.js';
import { ensureStructured, whitelistType, VOCAB_SUGGESTIONS, normalizeForEdit, semanticChoiceValue, applySemanticChoice } from '../src/lib/fiche.js';
import { validateFragment } from '../src/lib/schema.js';
import { createI18n } from '../src/i18n.js';

const fragment = {
  supersedes: 'old@1.0.0',
  tables: {
    vehicles: {
      pk: 'id',
      contract_exclude: ['internal_note'],
      fields: {
        id: { type: 'bigint', serial: true },
        created_at: { type: 'timestamptz' },
        registration: { type: 'text', not_null: true },               // not annotated
        description: { type: 'text', lang: true, align: 'dcterms:description' }, // annotated
        created_by: { type: 'bigint', fk: 'users', node_kind: 'iri' },    // annotated
        internal_note: { type: 'text' }                                   // excluded
      }
    }
  }
};

test('coverage counts non-service, non-excluded fields only', () => {
  const c = coverage(fragment);
  assert.strictEqual(c.total, 3);            // registration, description, created_by
  assert.strictEqual(c.annotated, 2);        // description + created_by
  assert.ok(Math.abs(c.ratio - 2 / 3) < 1e-9);
});

test('isServiceField: service columns + contract_exclude (R1.4)', () => {
  const t = fragment.tables.vehicles;
  assert.ok(isServiceField('id', t));
  assert.ok(isServiceField('created_at', t));
  assert.ok(isServiceField('internal_note', t));
  assert.ok(!isServiceField('registration', t));
});

test('isAnnotated: any semantic key counts', () => {
  assert.ok(!isAnnotated({ type: 'text' }));
  assert.ok(isAnnotated({ type: 'text', lang: true }));
  assert.ok(isAnnotated({ type: 'text', align: 'geo:lat' }));
  assert.ok(isAnnotated({ type: 'text', label_i18n: { en: 'X' } }));
  assert.ok(isAnnotated({ type: 'text', node_kind: 'iri' }));
});

test('R1.2: physical table name drives IRIs', () => {
  assert.strictEqual(physicalTable('fleet', 'vehicles'), 'store_fleet_vehicles');
  assert.strictEqual(physicalTable(null, 'tickets'), 'tickets');
  assert.strictEqual(
    nsIri('https://pod.example/', 'fleet', 'vehicles'),
    'https://pod.example/ns/app/store_fleet_vehicles#');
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

test('rev 4.14 — editableFields: business fields only (R1.4), unannotated first', () => {
  const rows = editableFields(fragment);
  assert.deepEqual(rows.map(r => r.field).sort(), ['created_by', 'description', 'registration']);
  assert.equal(rows[0].field, 'registration', 'unannotated first');
  assert.equal(rows[0].annotated, false);
  assert.ok(!rows.some(r => r.field === 'id' || r.field === 'created_at' || r.field === 'internal_note'));
});

test('rev 4.14 — ensureStructured: SQL-ish string → annexe-A object (no string spread)', () => {
  assert.deepEqual(ensureStructured('text not null'), { type: 'text', not_null: true });
  assert.deepEqual(ensureStructured('bigserial'), { type: 'bigint', serial: true });
  assert.deepEqual(ensureStructured('double precision'), { type: 'numeric' });
  assert.deepEqual(ensureStructured('timestamptz default now()'), { type: 'timestamptz', default: 'now()' });
  assert.deepEqual(ensureStructured("text check in ('OPEN','CLOSED')"), { type: 'text', check_in: ['OPEN', 'CLOSED'] });
  // rev 4.31: quoted default survives the round-trip (was dropped → server saw column_modified)
  assert.deepEqual(ensureStructured("text default 'OPEN' check in ('OPEN','IN_PROGRESS','RESOLVED','CLOSED')"),
    { type: 'text', check_in: ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'], default: 'OPEN' });
  assert.deepEqual(ensureStructured("text default 'OPEN'::text"), { type: 'text', default: 'OPEN' });
  assert.deepEqual(ensureStructured('bigint fk users(id)'), { type: 'bigint', fk: 'users' });
  assert.deepEqual(ensureStructured({ type: 'text', align: 'geo:lat' }), { type: 'text', align: 'geo:lat' });
  assert.equal(whitelistType('double precision'), 'numeric');
  assert.equal(whitelistType('integer'), 'bigint');
  assert.equal(whitelistType('text'), 'text');
  assert.ok(VOCAB_SUGGESTIONS.some(v => v.value === 'geo:lat' && v.labelKey === 'vocab.geo.lat'));
});

test('rev 4.14 — i18n.t interpolates {vars}', () => {
  const t = createI18n('fr').t;
  assert.equal(t('profile.progress', { done: 2, total: 7 }), '2 champ(s) sur 7 décrit(s)');
  assert.equal(createI18n('en').t('profile.title', { source: 'core' }), 'Edit model — core');
});

test('rev 4.15 — normalizeForEdit: core model.json (SQL strings + core-only root keys) → valid annexe A', () => {
  const core = {
    $comment: 'core model', base_iri: 'https://pod/', business_rules: [],
    tables: {
      buildings: {
        pk: 'id', owner: null, published: true, internal: false,
        label_i18n: { en: 'Buildings', fr: 'Bâtiments' },
        fields: {
          id: 'bigserial', name: 'text not null', lat: 'double precision',
          created_at: 'timestamptz default now()',
        },
      },
      components: { pk: 'id', internal: true, fields: { id: 'bigserial', slug: 'text' } },
    },
  };
  const norm = normalizeForEdit(core);
  assert.deepEqual(Object.keys(norm), ['tables'], 'core-only root keys stripped');
  assert.deepEqual(norm.tables.buildings.fields.lat, { type: 'numeric' });
  assert.deepEqual(norm.tables.buildings.fields.name, { type: 'text', not_null: true });
  const v = validateFragment(norm);
  assert.ok(v.ok, 'no false errors: ' + JSON.stringify(v.errors));
  // idempotent on structured E11 fragments
  const e11 = { tables: { vehicles: { pk: 'id', published: true, fields: { id: { type: 'bigint', serial: true }, plate: { type: 'text', align: 'dcterms:identifier', description_i18n: { en: 'Plate' } } } } } };
  assert.deepEqual(normalizeForEdit(e11), e11);
  assert.ok(validateFragment(e11).ok, 'internal + description_i18n accepted (annexe A v0.5/v0.6)');
});

test('rev 4.15 — editableTables/internalTableCount: internal system tables excluded', () => {
  const frag = { tables: {
    buildings: { pk: 'id', fields: { id: { type: 'bigint', serial: true } } },
    components: { pk: 'id', internal: true, fields: { id: { type: 'bigint', serial: true } } },
  } };
  assert.deepEqual(editableTables(frag), ['buildings']);
  assert.equal(internalTableCount(frag), 1);
});

test('rev 4.15 — validateFragment dialect: core allows fk to any table + core table keys, e11 stays strict', () => {
  const core = normalizeForEdit({
    tables: {
      tickets: { pk: 'id', published: true, fields: { id: 'bigserial', building_id: 'bigint fk buildings(id)' } },
      comments: { pk: 'id', parent: 'tickets', parent_fk: 'ticket_id', fields: { id: 'bigserial', ticket_id: 'bigint fk tickets(id)' } },
      components: { pk: 'slug', internal: true, $comment: 'x', unique: ['slug'], fields: { slug: 'text not null' } },
    },
  });
  assert.ok(validateFragment(core, undefined, 'core').ok, 'core dialect: ' + JSON.stringify(validateFragment(core, undefined, 'core').errors));
  const strict = validateFragment(core); // e11 default
  assert.ok(!strict.ok, 'e11 dialect still rejects fk≠users / core table keys / pk≠id');
});

test('rev 4.21 — semanticChoiceValue / applySemanticChoice: business choices map to node_kind+align', () => {
  assert.equal(semanticChoiceValue({ type: 'text' }), '');
  assert.equal(semanticChoiceValue({ type: 'text', node_kind: 'literal' }), 'literal');
  assert.equal(semanticChoiceValue({ type: 'bigint', fk: 'buildings' }), 'iri');
  assert.equal(semanticChoiceValue({ type: 'numeric', align: 'geo:lat' }), 'vocab:geo:lat');
  assert.equal(semanticChoiceValue({ type: 'text', align: 'x:custom' }), 'custom');
  assert.deepEqual(applySemanticChoice({ type: 'numeric' }, 'vocab:geo:lat'), { type: 'numeric', node_kind: 'literal', align: 'geo:lat' });
  assert.deepEqual(applySemanticChoice({ type: 'text', align: 'foaf:mbox' }, 'iri'), { type: 'text', node_kind: 'iri' });
  assert.deepEqual(applySemanticChoice({ type: 'text', node_kind: 'literal', align: 'geo:lat' }, 'literal'), { type: 'text', node_kind: 'literal' });
  assert.deepEqual(applySemanticChoice({ type: 'text', align: 'x:custom' }, 'custom'), { type: 'text', align: 'x:custom' });
  assert.deepEqual(applySemanticChoice({ type: 'text', node_kind: 'literal' }, ''), { type: 'text' });
});

test('rev 4.24 — addField: adds a valid field; rejects collision / bad name / service name / bad type', () => {
  const frag = { tables: { buildings: { pk: 'id', fields: { id: { type: 'bigint', serial: true }, name: { type: 'text', not_null: true } } } } };
  const ok = addField(frag, 'buildings', { name: 'floor_count', type: 'numeric', required: true });
  assert.ok(ok.ok);
  assert.deepEqual(ok.fragment.tables.buildings.fields.floor_count, { type: 'numeric', not_null: true });
  assert.deepEqual(frag.tables.buildings.fields.floor_count, undefined, 'original fragment untouched');
  assert.ok(validateNewField(frag, 'buildings', 'name', 'text').some(e => e.includes('already exists')));
  assert.ok(validateNewField(frag, 'buildings', 'BadName', 'text').some(e => e.includes('name must match')));
  assert.ok(validateNewField(frag, 'buildings', 'id', 'text').some(e => e.includes('reserved')));
  assert.ok(validateNewField(frag, 'buildings', 'x', 'varchar').some(e => e.includes('type')));
  assert.equal(addField(frag, 'buildings', { name: 'name', type: 'text' }).ok, false);
  // schema stays valid after add (annexe A)
  assert.ok(validateFragment(ok.fragment).ok);
});

test('rev 4.27 — addTable: creates a new published table with system id; rejects bad names/collisions/reserved', () => {
  const frag = { tables: { buildings: { pk: 'id', fields: { id: { type: 'bigint', serial: true } } } } };
  const ok = addTable(frag, 'shoes', ['tickets']);
  assert.ok(ok.ok);
  assert.deepEqual(ok.fragment.tables.shoes, { pk: 'id', published: true, fields: { id: { type: 'bigint', serial: true } } });
  assert.ok(!('shoes' in frag.tables), 'original untouched');
  assert.ok(validateNewTable(frag, 'Shoes').some(e => e.includes('name must match')));
  assert.ok(validateNewTable(frag, 'buildings').some(e => e.includes('already exists')));
  assert.ok(validateNewTable(frag, 'tickets', ['tickets']).some(e => e.includes('another source')));
  assert.ok(validateNewTable(frag, 'shapes').some(e => e.includes('reserved')));
  assert.equal(addTable(frag, 'buildings').ok, false);
  assert.ok(validateFragment(ok.fragment, undefined, 'core').ok, 'new table valid in core dialect');
});
