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
