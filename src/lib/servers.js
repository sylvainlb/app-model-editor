// servers.js — rev 4.32 + rev 4.33: the data servers of the 'sources' view (pure, node --test).
// v1 core: the local pod (URL = base of the component, name = its host).
// rev 4.33: extra servers added MANUALLY by the user via the "Add a data source" button,
// stored in localStorage (STORAGE_KEY) — a local preference, same regime as drafts (R2.2):
// no server-side persistence, E8 (federated catalogue) untouched; when E8 lands, manual and
// federated entries coexist in the same list, same view format.
export const STORAGE_KEY = 'fap.dataSources.v1';

export function serversFromBase(base, { extra = [] } = {}) {
  const url = base || '';
  let name = url;
  try { name = new URL(url).host || url; } catch { /* keep the raw base as name */ }
  const local = { id: 'local', name, url, local: true };
  return [local, ...extra.filter((s) => s && s.id && s.id !== 'local')];
}

function storageOrDefault(storage) {
  return storage || (typeof localStorage !== 'undefined' ? localStorage : null);
}

export function loadExtraSources(storage) {
  const s = storageOrDefault(storage);
  if (!s) return [];
  try {
    const v = JSON.parse(s.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(v) ? v.filter((x) => x && x.id && x.url) : [];
  } catch { return []; }
}

export function saveExtraSources(extra, storage) {
  const s = storageOrDefault(storage);
  if (!s) return;
  s.setItem(STORAGE_KEY, JSON.stringify(extra.filter((x) => x && !x.local)));
}

// rev 4.33 — validate + add a manually-added data source.
// existing: all known servers (incl. the local one) → anti-duplicate on the host.
// Returns { ok, errors: ['url_invalid'|'url_not_http'|'duplicate'], source?, sources? }.
export function addSource(existing, { name, url } = {}, storage) {
  const errors = [];
  let u = null;
  try { u = new URL(String(url || '').trim()); } catch { errors.push('url_invalid'); }
  if (u && !/^https?:$/.test(u.protocol)) errors.push('url_not_http');
  const id = u ? u.host : null;
  if (id) {
    const localHost = (() => { try { return new URL(existing.find((s) => s.local)?.url || '').host; } catch { return null; } })();
    if (existing.some((s) => s.id === id) || (localHost && id === localHost)) errors.push('duplicate');
  }
  if (errors.length) return { ok: false, errors };
  const source = { id, name: String(name || '').trim() || id, url: u.origin + '/', local: false };
  const sources = [...existing, source];
  saveExtraSources(sources, storage);
  return { ok: true, errors: [], source, sources };
}

export function removeSource(existing, id, storage) {
  // the local pod is never removable (only manually-added servers are)
  const sources = existing.filter((s) => s.id !== id || s.local);
  saveExtraSources(sources, storage);
  return sources;
}
