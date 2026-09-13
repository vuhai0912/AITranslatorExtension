// Per-tab note of full-page translation progress for the popup and the
// toolbar badge. tabId -> Map(frameId -> progress): a page translates one frame
// at a time but a site may embed several, and a runaway inside an iframe has to
// show up in the popup, or the user has nothing to press to stop it.
// The note lives in the service worker's memory, so it is lost when the worker
// restarts and goes stale when the tab loads another document. The page itself
// is the authority and is asked again in both cases (syncWithPage). An iframe
// that claims to be busy but has gone quiet (removed from the page mid-batch
// never says goodbye) stops counting after a while. `api` is chrome,
// injectable for tests, and so is the clock.
const BADGE_COLOR = '#4f46e5';
const STALE_IFRAME_MS = 90000;

function badgeTextFor(state) {
  if (!state || state.status !== 'translated' || !state.targetLang) return '';
  return state.targetLang.split('-')[0].toUpperCase().slice(0, 3);
}

export function createPageTranslationTabState({ api, now = Date.now, staleIframeMs = STALE_IFRAME_MS }) {
  const tabFrames = new Map();

  async function setBadge(tabId, state) {
    try {
      await api.action.setBadgeBackgroundColor({ tabId, color: BADGE_COLOR });
      await api.action.setBadgeText({ tabId, text: badgeTextFor(state) });
    } catch (_error) {
      // Tab may be gone
    }
  }

  function frameProgressFrom(report) {
    return {
      targetLang: report.targetLang,
      mode: report.mode,
      done: report.done,
      total: report.total,
      busy: Boolean(report.busy),
      pausedUntil: Number(report.pausedUntil) || 0,
      error: report.error || null,
      updatedAt: now(),
    };
  }

  // The top frame is synced with the page directly; an iframe still "busy"
  // without a word for a long time (and not paused) is presumed gone.
  function isGoneQuiet(frameId, frame, at) {
    return frameId !== 0 && frame.busy && at - frame.updatedAt > staleIframeMs && frame.pausedUntil <= at;
  }

  // One line for the whole tab: totals added up, and any frame still working or
  // reporting an error speaks for the tab.
  function stateOf(tabId) {
    const frames = tabFrames.get(tabId);
    if (!frames || frames.size === 0) return null;
    const at = now();
    const state = { status: 'translated', targetLang: null, mode: 'bilingual', done: 0, total: 0, busy: false, pausedUntil: 0, error: null };
    let counted = 0;
    for (const [frameId, frame] of frames) {
      if (isGoneQuiet(frameId, frame, at)) continue;
      counted += 1;
      state.done += frame.done || 0;
      state.total += frame.total || 0;
      state.busy = state.busy || frame.busy;
      state.pausedUntil = Math.max(state.pausedUntil, frame.pausedUntil || 0);
      if (!state.error && frame.error) state.error = frame.error;
      if (!state.targetLang && frame.targetLang) {
        state.targetLang = frame.targetLang;
        state.mode = frame.mode || state.mode;
      }
    }
    return counted > 0 ? state : null;
  }

  // A progress report from one frame: translating frames are noted, a frame
  // that went idle is forgotten.
  function recordFrame(tabId, frameId, report) {
    const frames = tabFrames.get(tabId);
    if (report && report.status === 'translated') {
      const forTab = frames || new Map();
      if (!frames) tabFrames.set(tabId, forTab);
      forTab.set(frameId, frameProgressFrom(report));
    } else if (frames) {
      frames.delete(frameId);
      if (frames.size === 0) tabFrames.delete(tabId);
    }
    const state = stateOf(tabId);
    setBadge(tabId, state);
    return state;
  }

  // Asks the top frame whether it is still translating and brings the note in
  // line: a new document (or no content script) clears the tab, an app that
  // only changed its URL, or a restarted worker, gets its note back.
  async function syncWithPage(tabId) {
    let report = null;
    try {
      report = await api.tabs.sendMessage(tabId, { action: 'pageTranslation:getState' }, { frameId: 0 });
    } catch (_error) {
      report = null;
    }
    if (report && report.ok && report.status === 'translated') return recordFrame(tabId, 0, report);
    tabFrames.delete(tabId);
    setBadge(tabId, null);
    return null;
  }

  return {
    stateOf,
    recordFrame,
    syncWithPage,
    hasTab: (tabId) => tabFrames.has(tabId),
    forgetTab: (tabId) => tabFrames.delete(tabId),
  };
}
