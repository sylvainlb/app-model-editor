// router.js — internal navigation state of <app-model-editor> (pure, no DOM — node --test).
// The component is embedded in the host app's SPA: no location.hash routing, just state.
export const VIEWS = ['gallery', 'card', 'edit', 'test', 'publish'];

export const initialState = { view: 'gallery', source: null };

// nav: { view, source? } → next state (validated); unknown views ignored
export function nextView(state, nav) {
  if (!nav || !VIEWS.includes(nav.view)) return state;
  if (nav.view === 'gallery') return { view: 'gallery', source: null };
  return { view: nav.view, source: nav.source ?? state.source };
}
