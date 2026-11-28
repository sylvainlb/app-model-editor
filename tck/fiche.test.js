// fiche.test.js — business-friendly presentation of the model card (screen 2, rev 4.8).
import test from 'node:test';
import assert from 'node:assert';
import { parseField, humanize, fieldLabel, tableLabel, fieldSummary, splitFields, semanticNote, fieldDescription } from '../src/lib/fiche.js';

const t = (k, vars) => vars ? `${k} ${JSON.stringify(vars)}` : k; // i18n keys pass through

test('parseField: core model.json SQL-ish strings → structured field', () => {
  assert.deepEqual(parseField('text not null'), { type: 'text', not_null: true });
  assert.deepEqual(parseField('bigserial'), { type: 'bigint', serial: true });
  assert.deepEqual(parseField('bigint fk users(id)'), { type: 'bigint', fk: 'users' });
  assert.deepEqual(parseField('double precision'), { type: 'double precision' });
  // rev 4.31: default round-trips (quoted or not), extracted after check_in — server fieldSignature parity
  assert.deepEqual(parseField("text default 'OPEN' check in ('OPEN','CLOSED')"), { type: 'text', check_in: ['OPEN', 'CLOSED'], default: 'OPEN' });
  assert.deepEqual(parseField('timestamptz default now()'), { type: 'timestamptz', default: 'now()' });
  assert.deepEqual(parseField("text default 'OPEN'::text"), { type: 'text', default: 'OPEN' });
  assert.deepEqual(parseField('text unique not null (comment)'), { type: 'text', unique: true, not_null: true });
});

test('parseField: E11 structured objects pass through', () => {
  const o = { type: 'text', not_null: true, label_i18n: { en: 'Title' } };
  assert.equal(parseField(o), o);
});

test('humanize / labels: label_i18n wins, pivot en + locale, fallback humanized', () => {
  assert.equal(humanize('created_by'), 'Created By');
  assert.equal(fieldLabel({ label_i18n: { en: 'Title', fr: 'Titre' } }, 'title', 'fr'), 'Titre');
  assert.equal(fieldLabel({ label_i18n: { en: 'Title' } }, 'title', 'fr'), 'Title');
  assert.equal(fieldLabel({}, 'building_id', 'en'), 'Building Id');
  assert.equal(tableLabel({ label_i18n: { en: 'Buildings', fr: 'Bâtiments' } }, 'buildings', 'fr'), 'Bâtiments');
  assert.equal(tableLabel({}, 'tickets', 'en'), 'Tickets');
});

test('fieldSummary: plain-language card (type, required, closed values, reference, semantic)', () => {
  const table = { fields: {} };
  const s = fieldSummary("text default 'OPEN' check in ('OPEN','IN_PROGRESS')", 'status', table, 'https://pod/', null, 'tickets', 'en', t);
  assert.equal(s.typeLabel, 'fiche.type.text');
  assert.equal(s.required, false);
  assert.deepEqual(s.closedValues, ['OPEN', 'IN_PROGRESS']);
  assert.equal(s.kindLabel, 'fiche.sem.kind.literal');
  assert.ok(s.iri.endsWith('/ns/app/tickets#status'));
  const fk = fieldSummary('bigint fk buildings(id)', 'building_id', table, 'https://pod/', null, 'tickets', 'en', t);
  assert.equal(fk.typeLabel, 'fiche.type.reference');
  assert.equal(fk.reference, 'Buildings');
  assert.equal(fk.kindLabel, 'fiche.sem.kind.iri');
});

test('rev 4.9 — semanticNote: empty for a plain literal, shown only when annotated', () => {
  assert.equal(semanticNote({ path: 'https://pod/ns/app/tickets#title', aligned: null, lang: false, nodeKind: 'literal' }, null, t), '');
  assert.ok(semanticNote({ path: 'x', aligned: null, lang: true, nodeKind: 'literal' }, null, t).includes('multilingual'));
  assert.ok(semanticNote({ path: 'x', aligned: 'geo:lat', lang: false, nodeKind: 'literal' }, null, t).includes('geo:lat'));
  assert.ok(semanticNote({ path: 'x', aligned: null, lang: false, nodeKind: 'iri (fk)' }, 'buildings', t).includes('iri'));
  // fieldSummary carries semNote
  const s = fieldSummary('text', 'title', { fields: {} }, 'https://pod/', null, 'tickets', 'en', t);
  assert.equal(s.semNote, '', 'default literal → no semantic noise on the card');
});

test('splitFields: system fields (id, created_at…) separated from business fields', () => {
  const td = { fields: { id: 'bigserial', title: 'text not null', created_at: 'timestamptz default now()' } };
  const { business, system } = splitFields(td, 'https://pod/', null, 'tickets', 'en', t);
  assert.deepEqual(business.map((b) => b.name), ['title']);
  assert.deepEqual(system.map((s) => s.name), ['id', 'created_at']);
  assert.ok(system.every((s) => s.service));
});

test('rev 4.13 — fieldDescription: description_i18n > align vocabulary > naming convention > empty', () => {
  assert.equal(fieldDescription({ description_i18n: { en: 'Floor area', fr: 'Surface au sol' } }, 'area_m2', 'fr'), 'Surface au sol');
  assert.equal(fieldDescription({ align: 'geo:lat' }, 'latitude', 'en'), 'Latitude (WGS84)');
  assert.equal(fieldDescription({ align: 'geo:long' }, 'lng', 'fr'), 'Longitude (WGS84)');
  assert.equal(fieldDescription('numeric', 'lat', 'en'), 'Latitude (WGS84)');
  assert.equal(fieldDescription('numeric', 'area_m2', 'fr'), 'Surface en m²');
  assert.equal(fieldDescription('text', 'name', 'en'), '');
});
