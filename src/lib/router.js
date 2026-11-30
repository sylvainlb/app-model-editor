// router.js — internal navigation state of <app-model-editor> (pure, no DOM — node --test).
// The component is embedded in the host app's SPA. rev 4.7: the state is mirrored in the
// query string (?view=card&source=core&table=buildings) via pushState/popstate, so a model
// fiche is bookmarkable/shareable and survives F5; the host route itself (/model-registry
// or /model-editor) is unchanged — only the query string moves.
export const VIEWS = ['gallery', 'card', 'edit', 'test', 'publish', 'source'];

export const initialState = { view: 'gallery', source: null, table: null };

// nav: { view, source?, table?, server? } → next state (validated); unknown views ignored
export function nextView(state, nav) {
  if (!nav || !VIEWS.includes(nav.view)) return state;
  if (nav.view === 'gallery') return { view: 'gallery', source: null, table: null };
  // rev 4.32: view 'source' (data sources) carries a server id instead of source/table.
  // An explicit server:null means "back to the server list" (distinct from an absent key).
  if (nav.view === 'source') {
    const server = Object.prototype.hasOwnProperty.call(nav, 'server') ? nav.server : state.server;
    return { view: 'source', source: null, table: null, server: server ?? null };
  }
  const table = nav.table !== undefined ? nav.table : (nav.view === 'card' ? null : state.table);
  return { view: nav.view, source: nav.source ?? state.source, table };
}

// rev 4.7 — deep-link helpers (query string on the current host route)
export function urlFor(state, pathname = '/model-registry') {
  const p = new URLSearchParams();
  if (state.view && state.view !== 'gallery') {
    p.set('view', state.view);
    if (state.view === 'source') {
      if (state.server) p.set('server', state.server);
    } else {
      if (state.source) p.set('source', state.source);
      if (state.table) p.set('table', state.table);
    }
  }
  const q = p.toString();
  return pathname + (q ? '?' + q : '');
}

export function stateFromUrl(search) {
  const p = new URLSearchParams(search || '');
  const view = p.get('view');
  if (!view || !VIEWS.includes(view)) return initialState;
  if (view === 'gallery') return { view: 'gallery', source: null, table: null };
  if (view === 'source') return { view: 'source', source: null, table: null, server: p.get('server') || null };
  return { view, source: p.get('source') || null, table: p.get('table') || null };
}
