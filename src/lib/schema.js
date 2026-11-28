// schema.js — client-side validation of a model fragment against annex A v0.4 (screen 3
// "validation on input", screen 4 "plain-language report"). Pure, no DOM — node --test.
// Mirrors ext/model-injection/nodes/lib/fragment.js (v0.4 whitelists + rules).

export const NAME_RE = /^[a-z][a-z0-9_]{0,62}$/;
export const SLUG_RE = /^[a-z][a-z0-9_]{1,30}$/;
export const RESERVED_TABLES = ['meta', 'shapes', 'validate', 'fragment']; // A.2 route collision
export const TYPES = ['text', 'bigint', 'numeric', 'boolean', 'timestamptz', 'jsonb'];
export const TABLE_KEYS = ['pk', 'owner', 'published', 'tombstone', 'outbox', 'fields',
  'align_class', 'label_i18n', 'contract_exclude', 'internal']; // v0.4 + v0.5 (internal)
const FIELD_KEYS = ['type', 'serial', 'not_null', 'unique', 'default', 'check_in', 'fk',
  'node_kind', 'lang', 'align', 'label_i18n', 'description_i18n']; // v0.4 + v0.6 (description_i18n)
const ROOT_KEYS = ['tables', 'supersedes']; // v0.4
// rev 4.15: core-only root metadata keys ($comment, base_iri, business_rules…) are NOT annexe A
// keys — normalizeForEdit() strips them before validation instead of flagging 79 false errors.
export const CORE_ONLY_ROOT_KEYS = ['$comment', 'base_iri', 'business_rules'];
const IRI_RE = /^[A-Za-z][A-Za-z0-9+.-]*:[^\s]+$/;
const LOCALE_RE = /^[a-z]{2}(-[A-Za-z0-9]{2,8})?$/;
const SUPERSEDES_RE = /^[a-z][a-z0-9_]{1,30}@[^^\s]+$/;

const QUOTAS = { maxTables: 10, maxFieldsPerTable: 40, maxFieldsPerPackage: 200, maxPayloadBytes: 256 * 1024, maxCheckIn: 32 };

function labelI18nErrors(v, path, errors) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) { errors.push({ path, message: 'label_i18n must be an object of locales' }); return; }
  const keys = Object.keys(v);
  if (!keys.length) errors.push({ path, message: 'label_i18n empty' });
  if (!('en' in v)) errors.push({ path, message: 'label_i18n requires the pivot key "en" (R1.1)' });
  for (const k of keys) {
    if (!LOCALE_RE.test(k)) errors.push({ path, message: `invalid locale "${k}"` });
    else if (typeof v[k] !== 'string' || !v[k]) errors.push({ path, message: `label_i18n.${k} must be a non-empty string` });
  }
}

// rev 4.15: dialect-aware validation. 'e11' (default) = strict annexe A wire format for packages
// injected via POST /admin/apps (fk only towards "users", pk = "id", no core-only keys).
// 'core' = the core model.json dialect (SQL-ish strings already normalized by normalizeForEdit):
// fk towards any table, core table metadata keys (parent, parent_fk, container_name, unique,
// $comment) and non-"id" pk on internal tables are legitimate there. The SERVER remains the
// strict authority for E11 injection; the client validator only gives UX feedback on the draft.
export function validateFragment(fragment, rawBytes, dialect = 'e11') {
  const isCore = dialect === 'core';
  const tableKeys = isCore ? [...TABLE_KEYS, 'parent', 'parent_fk', 'container_name', 'unique', '$comment'] : TABLE_KEYS;
  const errors = [];
  const err = (path, message) => errors.push({ path, message });
  if (rawBytes !== undefined && rawBytes > QUOTAS.maxPayloadBytes) err('fragment', `payload > ${QUOTAS.maxPayloadBytes} bytes`);
  if (!fragment || typeof fragment !== 'object' || Array.isArray(fragment)) { err('fragment', 'root object expected'); return { ok: false, errors }; }
  for (const k of Object.keys(fragment)) if (!ROOT_KEYS.includes(k)) err('fragment', `unauthorized root key: ${k}`);
  if (fragment.supersedes !== undefined && (typeof fragment.supersedes !== 'string' || !SUPERSEDES_RE.test(fragment.supersedes)))
    err('fragment.supersedes', 'must be "<slug>@<version>" (R1.6)');
  const tables = fragment.tables;
  if (!tables || typeof tables !== 'object' || Array.isArray(tables)) { err('fragment.tables', 'object required'); return { ok: false, errors }; }
  const tNames = Object.keys(tables);
  if (tNames.length < 1) err('fragment.tables', 'min 1 table');
  if (tNames.length > QUOTAS.maxTables) err('fragment.tables', `> ${QUOTAS.maxTables} tables (quota)`);
  let total = 0;
  for (const [t, spec] of Object.entries(tables)) {
    const tp = `tables.${t}`;
    if (!NAME_RE.test(t)) err(tp, 'table name outside regex');
    if (RESERVED_TABLES.includes(t)) err(tp, `reserved table name (route collision, A.2): ${t}`);
    if (!spec || typeof spec !== 'object' || Array.isArray(spec)) { err(tp, 'object expected'); continue; }
    for (const k of Object.keys(spec)) if (!tableKeys.includes(k)) err(`${tp}`, `unauthorized key ${k}`);
    if (typeof spec.pk !== 'string' || !NAME_RE.test(spec.pk)) err(tp, 'invalid pk');
    else if (spec.pk !== 'id' && !(isCore && spec.internal === true)) err(tp, 'pk must be "id" in v1');
    if (spec.align_class !== undefined && (typeof spec.align_class !== 'string' || !IRI_RE.test(spec.align_class))) err(`${tp}.align_class`, 'must be an IRI (or prefixed form)');
    if (spec.label_i18n !== undefined) labelI18nErrors(spec.label_i18n, `${tp}.label_i18n`, errors);
    if (spec.contract_exclude !== undefined) {
      if (!Array.isArray(spec.contract_exclude) || spec.contract_exclude.some(x => typeof x !== 'string' || !NAME_RE.test(x))) err(`${tp}.contract_exclude`, 'array of field names');
    }
    const fields = spec.fields;
    if (!fields || typeof fields !== 'object') { err(`${tp}.fields`, 'required'); continue; }
    const fNames = Object.keys(fields);
    if (fNames.length < 1) err(`${tp}.fields`, 'min 1 field');
    if (fNames.length > QUOTAS.maxFieldsPerTable) err(`${tp}.fields`, `> ${QUOTAS.maxFieldsPerTable} fields (quota)`);
    total += fNames.length;
    for (const [f, fd] of Object.entries(fields)) {
      const fp = `${tp}.fields.${f}`;
      if (!NAME_RE.test(f)) err(fp, 'field name outside regex');
      if (!fd || typeof fd !== 'object' || Array.isArray(fd)) { err(fp, 'object expected'); continue; }
      for (const k of Object.keys(fd)) if (!FIELD_KEYS.includes(k)) err(fp, `unauthorized key ${k}`);
      if (!TYPES.includes(fd.type)) err(fp, `type not whitelisted: ${fd.type}`);
      for (const b of ['serial', 'not_null', 'unique', 'lang']) if (fd[b] !== undefined && typeof fd[b] !== 'boolean') err(fp, `${b} must be boolean`);
      if (fd.node_kind !== undefined && !['iri', 'literal'].includes(fd.node_kind)) err(fp, 'node_kind must be "iri"|"literal"');
      if (fd.align !== undefined && (typeof fd.align !== 'string' || !IRI_RE.test(fd.align))) err(fp, 'align must be an IRI (or prefixed form)');
      if (fd.label_i18n !== undefined) labelI18nErrors(fd.label_i18n, `${fp}.label_i18n`, errors);
      if (fd.description_i18n !== undefined) labelI18nErrors(fd.description_i18n, `${fp}.description_i18n`, errors); // v0.6: same locales rules
      if (fd.check_in !== undefined && (!Array.isArray(fd.check_in) || fd.check_in.some(x => typeof x !== 'string'))) err(fp, 'check_in = array of strings');
      else if (Array.isArray(fd.check_in) && fd.check_in.length > QUOTAS.maxCheckIn) err(fp, `check_in > ${QUOTAS.maxCheckIn} items (quota)`);
      if (fd.fk !== undefined && !(isCore || fd.fk === 'users')) err(fp, 'fk allowed only towards "users"');
    }
    if (spec.contract_exclude) for (const x of spec.contract_exclude) if (!fields[x]) err(`${tp}.contract_exclude`, `unknown field "${x}"`);
  }
  if (total > QUOTAS.maxFieldsPerPackage) err('fragment', `> ${QUOTAS.maxFieldsPerPackage} fields/package (quota)`);
  return { ok: errors.length === 0, errors };
}
