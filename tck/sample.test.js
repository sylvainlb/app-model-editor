// sample.test.js — rev 4.22: generated test sample for screen 4 (node --test tck/)
import test from 'node:test';
import assert from 'node:assert';
import { sampleForTable, sampleTableName } from '../src/lib/sample.js';
import { normalizeForEdit } from '../src/lib/fiche.js';

const core = normalizeForEdit({
  tables: {
    buildings: {
      pk: 'id', published: true,
      fields: {
        id: 'bigserial', name: 'text not null', lat: 'double precision', area_m2: 'double precision',
        kind: "text check in ('OFFICE','WAREHOUSE')", created_at: 'timestamptz default now()'
      }
    },
    tickets: { pk: 'id', published: true, fields: { id: 'bigserial', title: 'text not null', building_id: 'bigint fk buildings(id)', status: "text default 'OPEN' check in ('OPEN','IN_PROGRESS')" } }
  }
});

test('rev 4.22 — sampleForTable builds a JSON-LD node with @type = table ns and example values per type', () => {
  const s = sampleForTable(core, 'buildings', { baseIri: 'http://localhost:5173/', slug: null });
  assert.equal(s['@type'], 'http://localhost:5173/ns/app/buildings#');
  assert.equal(s['@id'], 'http://localhost:5173/buildings/1');
  assert.equal(s['app:name'], 'Exemple de name');
  assert.equal(s['app:lat'], 42);
  assert.equal(s['app:kind'], 'OFFICE', 'check_in respected');
  assert.ok(!('app:id' in s) && !('app:created_at' in s), 'service fields excluded');
});

test('rev 4.22 — fk → @id link; align → vocab key; lang → langString; geo align → coordinates', () => {
  const s = sampleForTable(core, 'tickets', { baseIri: 'http://x/', slug: null });
  assert.deepEqual(s['app:building_id'], { '@id': 'http://x/buildings/1' });
  assert.equal(s['app:status'], 'OPEN');
  const frag = { tables: { t: { pk: 'id', published: true, fields: {
    id: { type: 'bigint', serial: true },
    lat: { type: 'numeric', align: 'geo:lat' },
    mail: { type: 'text', align: 'foaf:mbox' },
    desc: { type: 'text', lang: true, align: 'dcterms:description' }
  } } } };
  const s2 = sampleForTable(frag, 't', { baseIri: 'http://x/', slug: 'pkg' });
  assert.equal(s2['@id'], 'http://x/apps/pkg/t/1');
  assert.equal(s2['geo:lat'], 48.8566);
  assert.equal(s2['foaf:mbox'], 'alice@example.org');
  assert.deepEqual(s2['dcterms:description'], { '@value': 'Exemple de texte', '@language': 'fr' });
  assert.equal(s2['@context'].geo, 'http://www.w3.org/2003/01/geo/wgs84_pos#');
});

test('rev 4.22 — sampleTableName: selected table, else first published business table', () => {
  assert.equal(sampleTableName(core, 'tickets'), 'tickets');
  assert.equal(sampleTableName(core, null), 'buildings');
  assert.equal(sampleTableName(core, 'nope'), 'buildings');
  assert.equal(sampleForTable(core, 'missing', {}), null);
});
