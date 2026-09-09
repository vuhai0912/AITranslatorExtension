// Per-frame orchestration of full-page translation: collects context and
// segments, requests the page profile in parallel, schedules batches
// viewport-first, renders results, watches dynamic content, translates
// attributes last, and restores everything on request.
(function (ns) {
  const pt = ns.pageTranslation = ns.pageTranslation || {};
  const BATCH_MAX_SEGMENTS = 50;
  const BATCH_MAX_CHARS = 4000;
  const CONCURRENCY = 3;
  const PAGE_CHAR_CAP = 60000;
  const PREVIOUS_PAIR_MAX_CHARS = 300;
  const ATTRIBUTE_START_DELAY_MS = 2000;
  const DETECTION_SAMPLE_CHARS = 2000;
  const RETRY_AFTER_CAP_SECONDS = 300;
  const TRANSIENT_RETRY_MS = 3000;
  const NOTICE_THROTTLE_MS = 8000;
  const isTopFrame = window === window.top;

  // How long the scheduler should pause before retrying a failed batch;
  // 0 means the failure is permanent for that batch.
  function retryDelayFor(error) {
    const code = error && error.code;
    if (code === 'RATE_LIMITED' || code === 'CHARACTER_BUDGET_EXCEEDED') {
      const seconds = Math.min(Math.max(Number(error.retryAfterSeconds) || 1, 1), RETRY_AFTER_CAP_SECONDS);
      return seconds * 1000;
    }
    if (code === 'NETWORK_ERROR' || code === 'TRANSLATION_UNAVAILABLE' || (error && error.status >= 500)) return TRANSIENT_RETRY_MS;
    return 0;
  }

  const state = {
    status: 'idle', // idle | translated
    targetLang: null,
    sourceLang: null,
    mode: 'bilingual',
    pageContext: null,
    profile: null,
    previousPairs: [],
    renderer: null,
    scheduler: null,
    observer: null,
    attributeApplier: null,
    mainRoot: null,
    chrome: null, // page chrome tracker (header/nav/footer left untranslated)
    lastError: null,
    lastNoticeAt: 0,
    segmentCounter: 1,
    attributeCounter: 1,
    cache: pt.createTranslationCache({ maxEntries: 5000 }),
  };

  // Main-content segments are translated before navigation/sidebar text when
  // nothing is visible yet (e.g. the page opened scrolled to the middle).
  // Content added after the start (feeds, chat, SPA navigation) is what the
  // user is looking at right now, so it gets a boost over the initial backlog.
  function assignPriorities(segments, { dynamic = false } = {}) {
    const mainRoot = state.mainRoot;
    const hasMain = mainRoot && mainRoot !== document.body;
    const boost = dynamic ? -1 : 0;
    for (const segment of segments) {
      segment.priority = (hasMain && segment.anchor && mainRoot.contains(segment.anchor) ? 0 : 1) + boost;
    }
    return segments;
  }

  function sendToBackground(message) {
    return chrome.runtime.sendMessage(message);
  }

  function reportProgress() {
    if (!isTopFrame) return;
    const stats = state.scheduler ? state.scheduler.stats() : { total: 0, done: 0, inFlight: 0, pending: 0, pausedUntil: 0 };
    sendToBackground({
      action: 'pageTranslation:progress',
      status: state.status,
      targetLang: state.targetLang,
      mode: state.mode,
      done: stats.done,
      total: stats.total,
      busy: stats.inFlight > 0 || stats.pending > 0,
      pausedUntil: stats.pausedUntil || 0,
      error: state.lastError,
    }).catch(() => {});
  }

  // One in-page notice per error burst (the popup shows the full detail).
  function notifyError(error) {
    const now = Date.now();
    if (!error.userMessage || typeof ns.showInPageNotice !== 'function') return;
    if (now - state.lastNoticeAt < NOTICE_THROTTLE_MS) return;
    state.lastNoticeAt = now;
    ns.showInPageNotice(error.userMessage);
  }

  async function requestProfile() {
    try {
      const response = await sendToBackground({
        action: 'pageTranslation:getProfile',
        pageContext: state.pageContext,
        targetLang: state.targetLang,
      });
      if (response && response.ok && state.status === 'translated') state.profile = response.profile;
    } catch (_error) {
      // Profile is optional; batches continue with light context.
    }
  }

  function lightContext() {
    const { url, title, headings } = state.pageContext;
    return { url, title, headings };
  }

  function rememberPair(sourceText, translatedText) {
    if (sourceText.length > PREVIOUS_PAIR_MAX_CHARS) return;
    state.previousPairs.push({ src: pt.stripPlaceholderTags(sourceText), tgt: pt.stripPlaceholderTags(translatedText) });
    if (state.previousPairs.length > 3) state.previousPairs.shift();
  }

  // Sends uncached texts to the server; returns Map id -> { text, source, skipped }.
  async function translateTexts(items) {
    const results = new Map();
    const uncached = [];
    for (const item of items) {
      const hit = state.cache.get(item.text, state.targetLang);
      if (hit) results.set(item.id, hit);
      else uncached.push(item);
    }
    if (uncached.length === 0) return results;

    let response;
    try {
      response = await sendToBackground({
        action: 'pageTranslation:translateBatch',
        targetLang: state.targetLang,
        sourceLang: state.sourceLang || undefined,
        pageContext: lightContext(),
        profile: state.profile || undefined,
        previousPairs: state.previousPairs.slice(-3),
        segments: uncached.map((item) => ({ id: item.id, text: item.text })),
      });
    } catch (_error) {
      response = { ok: false, error: { code: 'NETWORK_ERROR' } };
    }
    if (!response || !response.ok) {
      const error = (response && response.error) || { code: 'NETWORK_ERROR' };
      state.lastError = {
        code: error.code || 'BATCH_FAILED',
        retryAfterSeconds: error.retryAfterSeconds,
        userMessage: error.userMessage,
      };
      notifyError(state.lastError);
      throw Object.assign(new Error(state.lastError.code), { code: state.lastError.code, retryAfterMs: retryDelayFor(error) });
    }
    state.lastError = null;
    const byId = new Map(uncached.map((item) => [item.id, item]));
    for (const result of response.segments || []) {
      if (result.error || typeof result.text !== 'string') continue;
      const value = { text: result.text, source: result.source || 'ai', skipped: Boolean(result.skipped) };
      results.set(result.id, value);
      const item = byId.get(result.id);
      if (item) state.cache.set(item.text, state.targetLang, value);
    }
    return results;
  }

  function rootOf(segment) {
    return typeof segment.container.getRootNode === 'function' ? segment.container.getRootNode() : document;
  }

  // Spinners appear when the batch is sent and disappear with the result;
  // the renderer is pinned so a restart mid-flight (new language) neither
  // renders stale results nor touches the new renderer's spinners.
  async function translateSegmentBatch(batch) {
    const renderer = state.renderer;
    for (const segment of batch) pt.ensurePageTranslationStyles(rootOf(segment));
    renderer.markPending(batch);
    try {
      const results = await translateTexts(batch);
      if (state.status !== 'translated' || state.renderer !== renderer) return;
      const entries = [];
      for (const segment of batch) {
        const translation = results.get(segment.id);
        if (!translation) continue;
        entries.push({ segment, translation });
        if (!translation.skipped) rememberPair(segment.text, translation.text);
      }
      renderer.renderBatch(entries); // one layout pass for the whole batch
    } finally {
      renderer.clearPending(batch);
    }
  }

  async function translateAttributes() {
    if (state.status !== 'translated') return;
    const segments = pt.collectAttributeSegments(document.body, {
      startIndex: state.attributeCounter,
      isApplied: state.attributeApplier.isApplied,
      isSkippedElement: state.chrome.isRegion,
    });
    state.attributeCounter += segments.length;
    for (const batch of pt.planBatches(segments, { maxSegments: BATCH_MAX_SEGMENTS, maxChars: BATCH_MAX_CHARS })) {
      if (state.status !== 'translated') return;
      try {
        const results = await translateTexts(batch);
        if (state.status !== 'translated') return;
        for (const segment of batch) {
          const translation = results.get(segment.id);
          if (translation && !translation.skipped) state.attributeApplier.apply(segment, translation.text);
        }
      } catch (_error) {
        // Attributes are best effort.
      }
    }
  }

  // Elements reported by the mutation observer: brand new subtrees, or
  // existing containers whose direct text changed (SPA re-render). Runs that
  // sit directly inside a changed element are treated as fresh: their old
  // bilingual block is dropped and they are translated again (unchanged text
  // comes back from the cache without a request).
  function handleElementsAdded(elements) {
    if (state.status !== 'translated' || !state.scheduler) return;
    if (!state.mainRoot || !state.mainRoot.isConnected) state.mainRoot = pt.pickMainContentRoot(document);
    state.chrome.noteElementsAdded(elements);
    const fresh = [];
    for (const element of elements) {
      if (!element.isConnected || state.chrome.contains(element)) continue; // menus opening are not content
      if (state.mode === 'bilingual') {
        for (const child of [...element.children]) {
          if (child.classList && child.classList.contains('ait-translation-block')) child.remove();
        }
      }
      const segments = pt.collectSegments(element, {
        isNodeTranslated: (node) => node.parentNode !== element && state.renderer.isTranslatedNode(node),
        isSkippedElement: state.chrome.isRegion,
        startIndex: state.segmentCounter,
      });
      state.segmentCounter += segments.length;
      fresh.push(...assignPriorities(segments, { dynamic: true }));
    }
    if (fresh.length > 0) {
      state.scheduler.addSegments(fresh);
      reportProgress();
    }
  }

  function restore() {
    if (state.scheduler) state.scheduler.stop();
    if (state.observer) state.observer.stop();
    if (state.renderer) state.renderer.restoreAll();
    if (state.attributeApplier) state.attributeApplier.restoreAll();
    state.scheduler = null;
    state.observer = null;
    state.renderer = null;
    state.attributeApplier = null;
    state.chrome = null;
    state.profile = null;
    state.previousPairs = [];
    state.lastError = null;
    state.status = 'idle';
    reportProgress();
  }

  // includeChrome: the popup's "also translate menus, header and footer" switch.
  function start({ targetLang, mode, sourceLang, includeChrome }) {
    if (state.status === 'translated') restore();
    state.status = 'translated';
    state.targetLang = targetLang;
    state.sourceLang = sourceLang || null;
    state.mode = mode === 'replace' ? 'replace' : 'bilingual';
    state.pageContext = pt.collectPageContext({ sampleChars: 1500 });
    state.renderer = pt.createTranslationRenderer({ mode: state.mode });
    state.attributeApplier = pt.createAttributeApplier();
    state.previousPairs = [];
    state.profile = null;
    state.lastError = null;
    state.mainRoot = pt.pickMainContentRoot(document);
    state.chrome = pt.createPageChromeTracker(document, { enabled: !includeChrome });
    pt.ensurePageTranslationStyles(document);

    const segments = assignPriorities(pt.collectSegments(document.body, {
      isNodeTranslated: state.renderer.isTranslatedNode,
      isSkippedElement: state.chrome.isRegion,
      startIndex: state.segmentCounter,
    }));
    state.segmentCounter += segments.length;

    if (segments.length > 0) requestProfile();
    state.scheduler = pt.createViewportScheduler({
      translateBatch: translateSegmentBatch,
      batchMaxSegments: BATCH_MAX_SEGMENTS,
      batchMaxChars: BATCH_MAX_CHARS,
      concurrency: CONCURRENCY,
      pageCharCap: PAGE_CHAR_CAP,
      onProgress: reportProgress,
    });
    state.scheduler.start(segments);
    state.observer = pt.createDynamicContentObserver({
      onElementsAdded: handleElementsAdded,
      isOwnNode: (node) => Boolean(state.renderer) && state.renderer.isTranslatedNode(node),
    });
    state.observer.start();
    setTimeout(translateAttributes, ATTRIBUTE_START_DELAY_MS);
    reportProgress();
  }

  async function detectLanguage() {
    const sample = pt.extractVisibleText(document.body, DETECTION_SAMPLE_CHARS);
    const result = { hasText: pt.hasLetters(sample), lang: null, reliable: false, status: state.status, targetLang: state.targetLang, mode: state.mode };
    if (!result.hasText || !chrome.i18n || typeof chrome.i18n.detectLanguage !== 'function') return result;
    try {
      const detection = await chrome.i18n.detectLanguage(sample);
      const best = (detection.languages || []).filter((l) => l.language && l.language !== 'und').sort((a, b) => b.percentage - a.percentage)[0];
      if (best) {
        result.lang = best.language;
        result.reliable = Boolean(detection.isReliable);
      }
    } catch (_error) {
      // leave lang null
    }
    return result;
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message.action !== 'string') return false;
    switch (message.action) {
      case 'pageTranslation:start':
        start(message);
        sendResponse({ ok: true, status: state.status });
        return false;
      case 'pageTranslation:restore':
        restore();
        sendResponse({ ok: true, status: state.status });
        return false;
      case 'pageTranslation:getState': {
        const stats = state.scheduler ? state.scheduler.stats() : { total: 0, done: 0, inFlight: 0, pending: 0 };
        sendResponse({ ok: true, status: state.status, targetLang: state.targetLang, mode: state.mode, ...stats });
        return false;
      }
      case 'pageTranslation:detectLanguage':
        detectLanguage().then(sendResponse);
        return true;
      default:
        return false;
    }
  });

  pt.controller = { start, restore, getState: () => ({ ...state }) };
})(globalThis.AITranslator);
