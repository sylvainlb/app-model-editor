// sample.js — rev 4.22 (screen 4): generate a VALID sample document for one table of the draft
// fragment, so the test zone is pre-filled instead of asking the user to type JSON.
// Shape = the JSON-LD node expected by POST /shacl/preview { data } (ext/shacl validate()):
// { @context, @id, @type: <ns#>, <prefix>:<field>: value }. Pure, no DOM — node --test.
import { isServiceField, nsIri } from './profile.js';
import { parseField } from './fiche.js';

// well-known prefixes for the aligns we generate (align "geo:lat" → key "geo:lat", ctx geo → IRI)
export const KNOWN_CTX = {
  geo: 'http://www.w3.org/2003/01/geo/wgs84_pos#',
  foaf: 'http://xmlns.com/foaf/0.1/',
  dcterms: 'http://purl.org/dc/terms/',
  schema: 'https://schema.org/'
};

function exampleValue(f, name, base) {
  if (f.fk) return { '@id': `${base}${f.fk}/1` };
  if (f.node_kind === 'iri') return { '@id': `${base}example/1` };
  if (f.align === 'geo:lat') return 48.8566;
  if (f.align === 'geo:long' || f.align === 'geo:lon') return 2.3522;
  if (f.align === 'foaf:mbox') return 'alice@example.org';
  switch (f.type) {
    case 'bigint': return 1;
    case 'numeric': return 42;
    case 'boolean': return true;
    case 'timestamptz': return '2026-01-01T00:00:00Z';
    case 'jsonb': return {};
    default: // text
      if (f.check_in && f.check_in.length) return f.check_in[0];
      if (f.lang === true) return { '@value': 'Exemple de texte', '@language': 'fr' };
      return `Exemple de ${name.replace(/_/g, ' ')}`;
  }
}

// sampleForTable(fragment, tableName, { baseIri, slug }) → JSON-LD node (or null if no such table)
export function sampleForTable(fragment, tableName, { baseIri, slug } = {}) {
  const base = baseIri || 'http://localhost/';
  const td = fragment?.tables?.[tableName];
  if (!td) return null;
  const ns = nsIri(base, slug, tableName);
  const ctx = { app: ns };
  const node = {
    '@context': ctx,
    '@id': `${base}${slug ? `apps/${slug}/` : ''}${tableName}/1`,
    '@type': ns
  };
  for (const [name, raw] of Object.entries(td.fields || {})) {
    if (isServiceField(name, td)) continue;
    const f = parseField(raw);
    let key = f.align || `app:${name}`;
    if (f.align) {
      const pfx = f.align.slice(0, f.align.indexOf(':') + 1); // "geo:"
      const p = f.align.slice(0, f.align.indexOf(':'));
      if (KNOWN_CTX[p]) { ctx[p] = KNOWN_CTX[p]; key = f.align; } // prefixed form stays, ctx binds it
      else key = f.align; // unknown vocabulary → absolute IRI key (valid JSON-LD)
    }
    node[key] = exampleValue(f, name, base);
  }
  return node;
}

// first table worth sampling: the selected one if present, else the first published business table
export function sampleTableName(fragment, selected) {
  const tables = fragment?.tables || {};
  if (selected && tables[selected]) return selected;
  const pub = Object.entries(tables).find(([, td]) => td.published !== false && td.internal !== true);
  return (pub || Object.entries(tables)[0] || [null])[0];
}
