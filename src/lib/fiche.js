// fiche.js — business-friendly presentation helpers for the model card (screen 2, rev 4.8).
// Pure functions, no DOM: the component passes its i18n `t` in. English pivot keys, locales
// in src/locales/. Technical details (IRI, raw types) stay available in the "expert" fold.
import { isServiceField, semanticOf } from './profile.js';

// Normalize a field definition: E11 fragments use structured objects (annexe A v0.4+),
// the core model.json uses SQL-ish strings ("text not null", "bigint fk users(id)",
// "double precision", "text check in ('a','b')", trailing comment in parentheses).
// Both dialects are accepted (app-shape-editor rev 4.1 §3).
export function parseField(def) {
  if (def && typeof def === 'object') return def;
  let d = String(def ?? '').trim();
  const f = {};
  // check in (...) FIRST (it ends with a parenthesis — would be eaten by the comment strip)
  const chk = d.match(/^(.*?)\s+check\s+in\s*(\(.*\))\s*$/i);
  if (chk) {
    f.check_in = chk[2].slice(1, -1).split(',').map((s) => s.trim().replace(/^'|'$/g, ''));
    d = chk[1].trim();
  }
  const fkm = d.match(/^(\S+)\s+fk\s+(\w+)\((\w+)\)\s*$/i);
  if (fkm) { f.type = fkm[1].toLowerCase(); f.fk = fkm[2]; return f; }
  if (/\bbigserial\b/i.test(d)) { f.type = 'bigint'; f.serial = true; return f; }
  d = d.replace(/ \([^)]*\)\s*$/, '').trim(); // trailing comment in parentheses
  // default 'OPEN' / default 'OPEN'::text / default now() — extracted AFTER check_in (server parity)
  const defm = d.match(/^(.*?)\s+default\s+('[^']*'|\S+)\s*$/i);
  if (defm) {
    let v = defm[2].replace(/::\w+(\s+\w+)?\s*$/i, '').trim(); // strip SQL cast
    const q = v.match(/^'(.*)'$/s);
    if (q) v = q[1].replace(/''/g, "'");
    f.default = v;
    d = defm[1].trim();
  }
  if (/\bnot\s+null\b/i.test(d)) f.not_null = true;
  if (/\bunique\b/i.test(d)) f.unique = true;
  const first = d.split(/\s+/)[0].toLowerCase();
  f.type = first === 'double' ? 'double precision' : first;
  return f;
}

// "created_by" → "Created by"
export function humanize(name) {
  return String(name).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

// field label: localized label_i18n (pivot en + current lang) → humanized name
export function fieldLabel(field, name, lang = 'en') {
  const l = field?.label_i18n;
  if (l && typeof l === 'object') return l[lang] || l.en || humanize(name);
  return humanize(name);
}

// table label: table label_i18n → humanized table name
export function tableLabel(tableDef, tableName, lang = 'en') {
  const l = tableDef?.label_i18n;
  if (l && typeof l === 'object') return l[lang] || l.en || humanize(tableName);
  return humanize(tableName);
}

// raw DSL type → business label key
export function typeLabelKey(f) {
  if (f.fk) return 'fiche.type.reference';
  if (f.serial) return 'fiche.type.serial';
  switch (f.type) {
    case 'text': return 'fiche.type.text';
    case 'bigint': case 'integer': case 'int': return 'fiche.type.integer';
    case 'numeric': case 'double precision': return 'fiche.type.number';
    case 'boolean': return 'fiche.type.boolean';
    case 'timestamptz': case 'timestamp': return 'fiche.type.datetime';
    case 'date': return 'fiche.type.date';
    case 'jsonb': case 'json': return 'fiche.type.json';
    default: return 'fiche.type.text';
  }
}

// one field → business summary card data (t = i18n translate)
export function fieldSummary(rawField, name, table, baseIri, slug, tableName, lang, t) {
  const field = parseField(rawField);
  const sem = semanticOf(field, baseIri, slug, tableName, name);
  const service = isServiceField(name, table);
  const kindKey = sem.aligned ? 'fiche.sem.kind.aligned'
    : sem.nodeKind === 'iri' || sem.nodeKind === 'iri (fk)' ? 'fiche.sem.kind.iri'
    : sem.lang ? 'fiche.sem.kind.langstring'
    : 'fiche.sem.kind.literal';
  return {
    name,
    label: fieldLabel(field, name, lang),
    description: fieldDescription(rawField, name, lang),
    service,
    typeLabel: t(typeLabelKey(field)),
    required: !!field.not_null,
    cardinalityLabel: field.not_null ? t('fiche.required') : t('fiche.optional'),
    closedValues: field.check_in || [],
    reference: field.fk ? humanize(field.fk) : null,
    multilingual: !!sem.lang,
    aligned: sem.aligned ? sem.path : null,
    kindLabel: t(kindKey),
    semNote: semanticNote(sem, field.fk, t), // rev 4.9: '' unless actually annotated
    // expert fold:
    iri: sem.path,
    rawType: [field.type, field.serial ? 'serial' : null, field.not_null ? 'not null' : null, field.check_in ? `check in (${field.check_in.join(',')})` : null, field.fk ? `fk ${field.fk}` : null].filter(Boolean).join(' · '),
  };
}

// rev 4.13 — business description of a field, from the ontology when possible:
// priority: field description_i18n (structured fragments, annexe A v0.6) > align on a known
// shared vocabulary (mini curated dictionary, same idea as E4 semantics server-side)
// > naming convention (E4 inference: lat/lon → WGS84, *_m2 → m²). Empty string if unknown.
export const ALIGN_DESCRIPTIONS = {
  'geo:lat': { en: 'Latitude (WGS84)', fr: 'Latitude (WGS84)' },
  'geo:long': { en: 'Longitude (WGS84)', fr: 'Longitude (WGS84)' },
  'geo:lon': { en: 'Longitude (WGS84)', fr: 'Longitude (WGS84)' },
  'foaf:mbox': { en: 'Email address', fr: 'Adresse e-mail' },
  'foaf:name': { en: 'Full name', fr: 'Nom complet' },
  'schema:address': { en: 'Postal address', fr: 'Adresse postale' },
};

export function fieldDescription(rawField, name, lang = 'en') {
  const f = parseField(rawField);
  if (f.description_i18n && typeof f.description_i18n === 'object') {
    return f.description_i18n[lang] || f.description_i18n.en || '';
  }
  if (f.align && ALIGN_DESCRIPTIONS[f.align]) {
    const d = ALIGN_DESCRIPTIONS[f.align];
    return d[lang] || d.en || '';
  }
  // naming conventions (E4 inference)
  if (name === 'lat') return lang === 'fr' ? 'Latitude (WGS84)' : 'Latitude (WGS84)';
  if (name === 'lon' || name === 'lng') return lang === 'fr' ? 'Longitude (WGS84)' : 'Longitude (WGS84)';
  if (/_m2$/.test(name)) return lang === 'fr' ? 'Surface en m²' : 'Area in m²';
  if (/_id$/.test(name) && f.type !== 'bigint') return '';
  return '';
}

// rev 4.9: semantic note shown ONLY when the field is actually annotated
// (aligned / multilingual / IRI / reference) — a plain literal says nothing to a business user.
export function semanticNote(sem, fk, t) {
  if (sem.aligned) return t('fiche.sem.alignedTo', { iri: sem.aligned });
  if (fk) return t('fiche.sem.kind.iri');
  if (sem.lang) return t('fiche.sem.multilingual');
  return '';
}

// split fields: business fields first, system fields in a folded group
export function splitFields(table, baseIri, slug, tableName, lang, t) {
  const business = [], system = [];
  for (const [name, raw] of Object.entries(table.fields || {})) {
    const f = parseField(raw);
    const s = fieldSummary(f, name, table, baseIri, slug, tableName, lang, t);
    (s.service ? system : business).push(s);
  }
  return { business, system };
}

// rev 4.14 (screen 3, app-shape-editor) — helpers for the semantic profile editor.

// annexe A whitelisted types (E11). Core model.json strings use SQL types ("double precision",
// "integer"…) → mapped for draft editing/validation. Core has no E11 write channel in v1:
// these structured drafts are display/validation-only for the core source.
export const ANNEX_A_TYPES = ['text', 'bigint', 'numeric', 'boolean', 'timestamptz', 'jsonb'];

export function whitelistType(sqlType) {
  const t = String(sqlType || '').toLowerCase();
  if (ANNEX_A_TYPES.includes(t)) return t;
  if (t === 'double precision' || t === 'double' || t === 'real' || t === 'float') return 'numeric';
  if (t === 'integer' || t === 'int' || t === 'int4' || t === 'smallint' || t === 'int2') return 'bigint';
  if (t === 'varchar' || t === 'char' || t === 'character varying') return 'text';
  if (t === 'timestamp' || t === 'timestamp without time zone') return 'timestamptz';
  if (t === 'json') return 'jsonb';
  return 'text';
}

// Normalize any field def (E11 structured object OR core SQL-ish string) into a structured
// annexe-A-shaped object — so the editor never spreads a string when adding a semantic key
// (rev 4.14 bugfix: setKey on a core field used to corrupt the draft).
export function ensureStructured(def) {
  if (def && typeof def === 'object') return { ...def };
  const f = parseField(def);
  const out = {};
  if (f.type) out.type = whitelistType(f.type);
  if (f.serial) out.serial = true;
  if (f.not_null) out.not_null = true;
  if (f.unique) out.unique = true;
  if (f.check_in) out.check_in = f.check_in;
  if (f.fk) out.fk = f.fk;
  if (f.default !== undefined) out.default = f.default; // rev 4.31: quoted defaults ('OPEN') round-trip, not just now()/true/false
  return out;
}

// Common shared vocabularies proposed in the align input (datalist). labelKey → locales vocab.*.
export const VOCAB_SUGGESTIONS = [
  { value: 'geo:lat', labelKey: 'vocab.geo.lat' },
  { value: 'geo:long', labelKey: 'vocab.geo.long' },
  { value: 'foaf:name', labelKey: 'vocab.foaf.name' },
  { value: 'foaf:mbox', labelKey: 'vocab.foaf.mbox' },
  { value: 'schema:name', labelKey: 'vocab.schema.name' },
  { value: 'schema:address', labelKey: 'vocab.schema.address' },
  { value: 'dcterms:title', labelKey: 'vocab.dcterms.title' },
  { value: 'dcterms:description', labelKey: 'vocab.dcterms.description' },
  { value: 'dcterms:identifier', labelKey: 'vocab.dcterms.identifier' },
];

// rev 4.15 (screen 3): normalize any served model (core model.json OR E11 fragment) into a
// clean annexe-A-shaped editable draft — strips core-only root metadata ($comment, base_iri,
// business_rules) and converts SQL-ish string fields via ensureStructured(). Idempotent on
// already-structured E11 fragments. Without this, the core model showed 79 false schema errors.
export function normalizeForEdit(fragment) {
  const out = {};
  if (fragment?.supersedes !== undefined) out.supersedes = fragment.supersedes;
  out.tables = {};
  for (const [t, td] of Object.entries(fragment?.tables || {})) {
    const t2 = { ...td };
    t2.fields = {};
    for (const [f, fd] of Object.entries(td.fields || {})) t2.fields[f] = ensureStructured(fd);
    out.tables[t] = t2;
  }
  return out;
}

// rev 4.21 (screen 3) — the "This field contains" select offers business-meaningful choices that
// map to a (node_kind, align) pair, instead of the bare literal/iri dichotomy. Select values:
// '' | 'literal' | 'iri' | 'vocab:<align>' | 'custom' (align set manually, not in the list).
export function semanticChoiceValue(def) {
  if (!def || typeof def !== 'object') return '';
  if (def.fk || def.node_kind === 'iri') return 'iri';
  if (def.align) return VOCAB_SUGGESTIONS.some((v) => v.value === def.align) ? 'vocab:' + def.align : 'custom';
  return def.node_kind === 'literal' ? 'literal' : '';
}

export function applySemanticChoice(def, value) {
  const out = { ...(def && typeof def === 'object' ? def : {}) };
  if (value === 'iri') { out.node_kind = 'iri'; delete out.align; }
  else if (value === 'literal') { out.node_kind = 'literal'; delete out.align; }
  else if (typeof value === 'string' && value.startsWith('vocab:')) { out.node_kind = 'literal'; out.align = value.slice(6); }
  else if (value === '') { delete out.node_kind; delete out.align; }
  // 'custom' → keep the manually-set align untouched
  return out;
}
