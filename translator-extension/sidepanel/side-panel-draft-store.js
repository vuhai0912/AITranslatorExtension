// Keeps the side panel draft (source text + target language) in
// chrome.storage.session so closing and reopening the panel does not lose
// what the user typed. Writes are debounced; storage and timers are injected
// so the logic is testable without Chrome.
const DRAFT_STORAGE_KEY = 'sidePanelDraft';

export function createDraftStore({ storage, timers = globalThis, debounceMs = 300 }) {
  let pendingDraft = null;
  let timerId = null;

  async function write() {
    const draft = pendingDraft;
    pendingDraft = null;
    timerId = null;
    if (draft) await storage.set({ [DRAFT_STORAGE_KEY]: draft });
  }

  function cancelTimer() {
    if (timerId !== null) {
      timers.clearTimeout(timerId);
      timerId = null;
    }
  }

  // sourceLang is kept only when the user picked one (automatic detection is the default).
  function save(draft) {
    pendingDraft = { text: draft.text, targetLang: draft.targetLang };
    if (draft.sourceLang) pendingDraft.sourceLang = draft.sourceLang;
    cancelTimer();
    timerId = timers.setTimeout(write, debounceMs);
  }

  async function flush() {
    cancelTimer();
    await write();
  }

  async function load() {
    const data = await storage.get(DRAFT_STORAGE_KEY);
    const draft = data && data[DRAFT_STORAGE_KEY];
    if (!draft || typeof draft.text !== 'string') return null;
    const loaded = { text: draft.text, targetLang: draft.targetLang };
    if (draft.sourceLang) loaded.sourceLang = draft.sourceLang;
    return loaded;
  }

  async function clear() {
    cancelTimer();
    pendingDraft = null;
    await storage.remove(DRAFT_STORAGE_KEY);
  }

  return { save, flush, load, clear };
}
