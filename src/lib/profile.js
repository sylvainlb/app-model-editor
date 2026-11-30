// profile.js — pure helpers over model fragments (spec app-shape-editor rev 4).
// No DOM, no fetch: unit-tested with node --test.

export const SERVICE_FIELDS = ['id', 'created_at', 'updated_at', 'deleted_at']; // R1.4

export function isServiceField(name, table) {
  return SERVICE_FIELDS.includes(name) || (table.contract_exclude || []).includes(name);
}

// A field is "annotated" when it carries at least one semantic key (spec §4.2 screen 1:
// coverage = proportion of annotated fields).
export function isAnnotated(field) {
  return !!(field && (field.node_kind || field.lang === true || field.align || field.label_i18n));
}

// coverage(fragment) → { annotated, total, ratio } over non-service fields of all tables
export function coverage(fragment) {
  let annotated = 0, total = 0;
  for (const table of Object.values(fragment.tables || {})) {
    for (const [name, field] of Object.entries(table.fields || {})) {
      if (isServiceField(name, table)) continue;
      total++;
      if (isAnnotated(field)) annotated++;
    }
  }
  return { annotated, total, ratio: total === 0 ? 1 : annotated / total };
}

// R1.2: contract IRIs are computed on the PHYSICAL PG table name
export function physicalTable(slug, table) {
  return slug ? `store_${slug}_${table}` : table;
}

export function nsIri(baseIri, slug, table) {
  return `${baseIri}ns/app/${physicalTable(slug, table)}#`;
}

// Semantic summary of one field for the model card's semantic column (screen 2)
export function semanticOf(field, baseIri, slug, table, name) {
  const local = nsIri(baseIri, slug, table) + name;
  return {
    path: field.align || local,
    aligned: !!field.align,
    nodeKind: field.fk ? 'iri (fk)' : (field.node_kind || 'literal'),
    lang: field.lang === true,
    label: field.label_i18n?.en || name
  };
}

// "replaced" state: a source is superseded when another source's fragment carries
// supersedes: "<slug>@<version>" (R1.6, C13)
export function supersededSlugs(sources) {
  const out = new Set();
  for (const s of sources) {
    if (s.supersedes) out.add(s.supersedes.split('@')[0]);
  }
  return out;
}

export function stateLabel(source, replaced) {
  if (source.kind === 'core') return 'core';
  if (replaced.has(source.slug)) return 'replaced';
  return source.state; // installed | drift | revoked
}

// rev 4.14 (screen 3): editable business fields of a fragment, unannotated first —
// pure, unit-tested. Service/excluded fields are never editable (R1.4).
export function editableFields(fragment) {
  const out = [];
  for (const [t, td] of Object.entries(fragment?.tables || {})) {
    for (const [f, fd] of Object.entries(td.fields || {})) {
      if (isServiceField(f, td)) continue;
      out.push({ table: t, field: f, def: fd, annotated: isAnnotated(fd) });
    }
  }
  return out.sort((a, b) => Number(a.annotated) - Number(b.annotated));
}

// rev 4.15 (screen 3): tables a business user may describe = non-internal tables only
// (internal = server system tables, annexe A v0.5 — never editable as business objects).
export function editableTables(fragment) {
  return Object.entries(fragment?.tables || {})
    .filter(([, td]) => td && td.internal !== true)
    .map(([name]) => name);
}

// rev 4.15: count of internal (system) tables, for the editor's informational note
export function internalTableCount(fragment) {
  return Object.values(fragment?.tables || {}).filter((td) => td && td.internal === true).length;
}

// rev 4.24 (screen 3): structural editing in guided mode — add a field to the selected table.
// Pure validation + pure mutation, unit-tested. Rules: annexe A name regex, no collision with an
// existing field, no service-field name, whitelisted type, quotas (40 fields/table, 200/package).
import { NAME_RE, TYPES } from './schema.js';

export function validateNewField(fragment, tableName, name, type) {
  const errors = [];
  const td = fragment?.tables?.[tableName];
  if (!td) errors.push('unknown table');
  if (!NAME_RE.test(name || '')) errors.push('name must match ^[a-z][a-z0-9_]{0,62}$ (lowercase, digits, underscore)');
  if (td && td.fields && name in td.fields) errors.push(`field "${name}" already exists`);
  if (isServiceField(name || '', td || {})) errors.push(`"${name}" is a reserved system field`);
  if (!TYPES.includes(type)) errors.push(`type must be one of: ${TYPES.join(', ')}`);
  const count = td ? Object.keys(td.fields || {}).length : 0;
  if (count >= 40) errors.push('quota: max 40 fields per table');
  return errors;
}

// returns a NEW fragment with the field added (immutable-style, like the rest of the editor)
export function addField(fragment, tableName, { name, type, required }) {
  const errors = validateNewField(fragment, tableName, name, type);
  if (errors.length) return { ok: false, errors, fragment };
  const out = JSON.parse(JSON.stringify(fragment));
  const f = { type };
  if (required) f.not_null = true;
  out.tables[tableName].fields[name] = f;
  return { ok: true, errors: [], fragment: out };
}

// rev 4.27 (screen 1): "new model" button on the registry gallery — creates a new TABLE in the
// core draft and opens the editor on it. Pure validation + immutable add, unit-tested.
import { RESERVED_TABLES } from './schema.js';

export function validateNewTable(fragment, name, existingNames = []) {
  const errors = [];
  if (!NAME_RE.test(name || '')) errors.push('name must match ^[a-z][a-z0-9_]{0,62}$ (lowercase, digits, underscore)');
  if (RESERVED_TABLES.includes(name)) errors.push(`"${name}" is reserved (route collision)`);
  if ((fragment?.tables || {})[name]) errors.push(`model "${name}" already exists`);
  if (existingNames.includes(name)) errors.push(`"${name}" already exists in another source`);
  if (Object.keys(fragment?.tables || {}).length >= 10) errors.push('quota: max 10 tables');
  return errors;
}

export function addTable(fragment, name, existingNames = []) {
  const errors = validateNewTable(fragment, name, existingNames);
  if (errors.length) return { ok: false, errors, fragment };
  const out = JSON.parse(JSON.stringify(fragment));
  out.tables[name] = { pk: 'id', published: true, fields: { id: { type: 'bigint', serial: true } } };
  return { ok: true, errors: [], fragment: out };
}
