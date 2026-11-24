// draft.js — local draft persistence (R2.2): brouillon persisté localement (localStorage),
// récupération après fermeture accidentelle, aucun envoi au serveur sans confirmation.
// The editor has no backend of its own (§4.1): drafts never leave the browser until écran 5.
const PREFIX = 'app-model-editor:draft:';

export function draftKey(source) {
  return PREFIX + (source === 'core' ? 'core' : `pkg:${source}`);
}

export function saveDraft(source, draft) {
  const payload = { ...draft, updatedAt: new Date().toISOString() };
  localStorage.setItem(draftKey(source), JSON.stringify(payload));
  return payload;
}

export function loadDraft(source) {
  try {
    const raw = localStorage.getItem(draftKey(source));
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export function clearDraft(source) {
  localStorage.removeItem(draftKey(source));
}
