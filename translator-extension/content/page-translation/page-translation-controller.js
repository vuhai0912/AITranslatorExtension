// Per-frame orchestration of full-page translation: collects context and
// segments, schedules text and attribute batches for what is visible, requests
// the page profile with the first batch that goes out, renders results,
// watches dynamic content, and restores everything on request.
// Server requests go through a channel that is closed when translation stops
// and closes by itself when the page goes away, which aborts them on the
// server too. The top frame also stops the tab when the app changes screen.
(function (ns) {
  const pt = ns.pageTranslation = ns.pageTranslation || {};
  const BATCH_MAX_SEGMENTS = 50;
  // Chrome terminates an extension service worker whose fetch() response takes
  // more than 30 seconds, losing the finished work; a full 4000-character batch
  // took 29 s on the production model, so batches stay at half that.
  const BATCH_MAX_CHARS = 2000;
  const CONCURRENCY = 3;
  // Content that arrives after the start gets its own budget, charged when it
  // is actually sent. The stable window and the repeat cap bound how often one
  // element may be retranslated; this bounds how much an app may feed us.
  const DYNAMIC_CHAR_CAP = 40000;
  // Collected but never shown (hidden re-renders) still holds memory and
  // observers: a much larger ceiling stops collecting altogether.
  const DYNAMIC_COLLECT_CHAR_CAP = 400000;
  // Batches in a row the server could translate none of before giving up.
  const EMPTY_BATCH_HALT_STREAK = 3;
  const RECHECK_DELAY_MS = 600;
  const PREVIOUS_PAIR_MAX_CHARS = 300;
  const ATTRIBUTE_START_DELAY_MS = 2000;
  const DETECTION_SAMPLE_CHARS = 2000;
  const RETRY_AFTER_CAP_SECONDS = 300;
  const TRANSIENT_RETRY_MS = 3000;
  const NOTICE_THROTTLE_MS = 8000;
  const IS_TOP_FRAME = window.top === window;

  // How long the scheduler should pause before retrying a failed batch;
  // 0 means the failure is permanent and the scheduler halts. A bare 429 (a
  // proxy or firewall in front of the server, no JSON body) is a rate limit too.
  function retryDelayFor(error) {
    const code = error && error.code;
    if (code === 'RATE_LIMITED' || code === 'CHARACTER_BUDGET_EXCEEDED' || (error && error.status === 429)) {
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
    profileRequested: false,
    previousPairs: [],
    channel: null, // requests to the background, see background-request-channel
    renderer: null,
    scheduler: null,
    attributeScheduler: null,
    attributeTimer: null,
    observer: null,
    navigationWatcher: null, // top frame only
    changeThrottle: null,
    languageFilter: null, // drops paragraphs already written in the target language
    recheckQueued: null, // elements waiting out their stable window
    dynamicChars: 0, // dynamic content sent
    dynamicCollectedChars: 0,
    emptyBatchStreak: 0,
    attributeApplier: null,
    mainRoot: null,
    chrome: null, // page chrome tracker (header/nav/footer left untranslated)
    lastError: null,
    lastNoticeAt: 0,
    segmentCounter: 1,
    attributeCounter: 1,
    cache: pt.createTranslationCache({ maxEntries: 5000 }),
  };

  // Main-content segments are translated before navigation/sidebar text.
  // Content added after the start (feeds, chat, SPA navigation) is what the
  // user is looking at right now, so it gets a boost over the initial backlog.
  function assignPriorities(segments, { dynamic = false } = {}) {
    const mainRoot = state.mainRoot;
    const hasMain = mainRoot && mainRoot !== document.body;
    const boost = dynamic ? -1 : 0;
    for (const segment of segments) {
      segment.priority = (hasMain && segment.anchor && mainRoot.contains(segment.anchor) ? 0 : 1) + boost;
      if (dynamic) segment.dynamic = true;
    }
    return segments;
  }

  // sendMessage throws synchronously once the extension was reloaded under the page.
  function sendToBackground(message) {
    try {
      return chrome.runtime.sendMessage(message);
    } catch (error) {
      return Promise.reject(error);
    }
  }

  const cancelled = () => Object.assign(new Error('CANCELLED'), { code: 'CANCELLED' });
  const isFailedReply = (result) => !result || Boolean(result.error) || typeof result.text !== 'string';

  // What the popup shows for this frame, in segments. Segments waiting off
  // screen are not counted: they are only sent if the reader scrolls to them.
  function progressSnapshot() {
    const stats = state.scheduler
      ? state.scheduler.stats()
      : { done: 0, inFlight: 0, sending: 0, queued: 0, pausedUntil: 0, halted: false };
    const queued = stats.halted ? 0 : stats.queued;
    return {
      status: state.status,
      targetLang: state.targetLang,
      mode: state.mode,
      done: stats.done,
      total: stats.done + stats.sending + queued,
      busy: stats.inFlight > 0 || queued > 0,
      pausedUntil: stats.pausedUntil || 0,
      halted: Boolean(stats.halted),
      error: state.lastError,
    };
  }

  // Every frame reports: the background adds the frames up, so a translation
  // running inside an iframe is visible in the popup and can be stopped.
  function reportProgress() {
    sendToBackground({ action: 'pageTranslation:progress', ...progressSnapshot() }).catch(() => {});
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
    const channel = state.channel;
    if (!channel) return;
    const response = await channel.request({
      action: 'pageTranslation:getProfile',
      pageContext: state.pageContext,
      targetLang: state.targetLang,
    });
    // The profile is optional; batches continue with light context without it.
    if (response && response.ok && state.channel === channel) state.profile = response.profile;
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

  // Paragraphs that already read in the target language are marked done
  // without leaving the browser (see paragraph-language-filter).
  async function dropTextsAlreadyInTargetLanguage(items, results) {
    if (!state.languageFilter || items.length === 0) return items;
    const keep = [];
    for (const item of items) {
      if (await state.languageFilter.shouldSkip(item.text)) {
        results.set(item.id, { text: item.text, source: 'ai', skipped: true });
      } else {
        keep.push(item);
      }
    }
    return keep;
  }

  // Records the error for the popup and throws it with the retry delay the
  // scheduler should use (0 halts it).
  function failBatch(error, { retryAfterMs } = {}) {
    state.lastError = {
      code: error.code || 'BATCH_FAILED',
      retryAfterSeconds: error.retryAfterSeconds,
      userMessage: error.userMessage,
    };
    notifyError(state.lastError);
    throw Object.assign(new Error(state.lastError.code), {
      code: state.lastError.code,
      retryAfterMs: retryAfterMs === undefined ? retryDelayFor(error) : retryAfterMs,
    });
  }

  // Sends uncached texts to the server; returns Map id -> { text, source, skipped }.
  // needsProfile: the page profile is asked for alongside the first text batch
  // that actually goes out, so a frame with nothing visible (Gmail's hidden
  // widget iframes) costs no model call at all.
  async function translateTexts(items, { needsProfile = false } = {}) {
    const channel = state.channel;
    if (!channel) throw cancelled();
    const results = new Map();
    let uncached = [];
    for (const item of items) {
      const hit = state.cache.get(item.text, state.targetLang);
      if (hit) results.set(item.id, hit);
      else uncached.push(item);
    }
    uncached = await dropTextsAlreadyInTargetLanguage(uncached, results);
    // Stopped while language detection ran: this belongs to a translation that is over.
    if (state.channel !== channel) throw cancelled();
    if (uncached.length === 0) return results;
    if (needsProfile && !state.profileRequested) {
      state.profileRequested = true;
      requestProfile();
    }

    const response = await channel.request({
      action: 'pageTranslation:translateBatch',
      targetLang: state.targetLang,
      sourceLang: state.sourceLang || undefined,
      pageContext: lightContext(),
      profile: state.profile || undefined,
      previousPairs: state.previousPairs.slice(-3),
      segments: uncached.map((item) => ({ id: item.id, text: item.text })),
    });
    // Stopped on purpose (restore, new language, page left): nothing to report.
    if (state.channel !== channel) throw cancelled();
    if (!response || !response.ok) {
      const error = (response && response.error) || { code: 'NETWORK_ERROR' };
      if (error.code === 'CANCELLED') throw cancelled();
      failBatch(error);
    }
    const replies = response.segments || [];
    // The server answered but translated none of it. One such batch is left
    // untranslated, not retried: a segment neither the model nor the fallback
    // can handle must not stop the page. Several in a row mean both are down.
    if (replies.length > 0 && replies.every(isFailedReply)) {
      state.emptyBatchStreak += 1;
      if (state.emptyBatchStreak >= EMPTY_BATCH_HALT_STREAK) failBatch({ code: 'TRANSLATION_UNAVAILABLE' }, { retryAfterMs: 0 });
      return results;
    }
    state.emptyBatchStreak = 0;
    state.lastError = null;
    const byId = new Map(uncached.map((item) => [item.id, item]));
    for (const result of replies) {
      if (isFailedReply(result)) continue;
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
    for (const segment of batch) {
      if (segment.dynamic) state.dynamicChars += segment.text.length;
      pt.ensurePageTranslationStyles(rootOf(segment));
    }
    renderer.markPending(batch);
    try {
      const results = await translateTexts(batch, { needsProfile: true });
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

  // Attributes ride their own scheduler, so they follow the same visibility
  // rule as text: the title of a hidden inbox row is never sent. They are
  // best effort; that scheduler halts on its own after repeated failures.
  async function translateAttributeBatch(batch) {
    const applier = state.attributeApplier;
    const results = await translateTexts(batch);
    if (state.status !== 'translated' || state.attributeApplier !== applier) return;
    for (const segment of batch) {
      const translation = results.get(segment.id);
      if (translation && !translation.skipped) applier.apply(segment, translation.text);
    }
  }

  function translateAttributes() {
    state.attributeTimer = null;
    if (state.status !== 'translated' || !state.attributeScheduler) return;
    const segments = pt.collectAttributeSegments(document.body, {
      startIndex: state.attributeCounter,
      isApplied: state.attributeApplier.isApplied,
      isSkippedElement: state.chrome.isRegion,
    });
    state.attributeCounter += segments.length;
    state.attributeScheduler.start(segments);
  }

  // Elements reported by the mutation observer: brand new subtrees, or
  // existing containers whose direct text changed (SPA re-render). Runs that
  // sit directly inside a changed element are treated as fresh: their old
  // bilingual block is dropped and they are translated again (unchanged text
  // comes back from the cache without a request).
  // An element still being written to is asked about again once it settles;
  // the timer is tied to the translation that set it, not to whichever runs later.
  function scheduleRecheck(element) {
    const queued = state.recheckQueued;
    if (queued.has(element)) return;
    queued.add(element);
    setTimeout(() => {
      if (state.recheckQueued !== queued) return;
      queued.delete(element);
      handleElementsAdded([element]);
    }, RECHECK_DELAY_MS);
  }

  function handleElementsAdded(elements) {
    if (state.status !== 'translated' || !state.scheduler || state.scheduler.stats().halted) return;
    // The page has had its share, sent or collected.
    if (state.dynamicChars >= DYNAMIC_CHAR_CAP || state.dynamicCollectedChars >= DYNAMIC_COLLECT_CHAR_CAP) return;
    if (!state.mainRoot || !state.mainRoot.isConnected) state.mainRoot = pt.pickMainContentRoot(document);
    state.chrome.noteElementsAdded(elements);
    const fresh = [];
    for (const element of elements) {
      if (!element.isConnected || state.chrome.contains(element)) continue; // menus opening are not content
      const verdict = state.changeThrottle.verdict(element, pt.sourceFingerprint(element));
      if (verdict === 'skip') continue; // unchanged, or a ticker we have stopped following
      if (verdict === 'delay') { scheduleRecheck(element); continue; }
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
      state.dynamicCollectedChars += fresh.reduce((sum, segment) => sum + segment.text.length, 0);
      state.scheduler.addSegments(fresh);
      reportProgress();
    }
  }

  // The text scheduler gave up after repeated failures: stop feeding anything.
  // The page keeps what was translated and the popup shows the error; the
  // reader can show the original or start again.
  function handleSchedulerHalt(scheduler) {
    if (state.scheduler !== scheduler) return;
    if (state.observer) state.observer.stop();
    state.observer = null;
    if (state.attributeScheduler) state.attributeScheduler.stop();
    clearTimeout(state.attributeTimer);
    state.attributeTimer = null;
    reportProgress();
  }

  function restore() {
    if (state.navigationWatcher) state.navigationWatcher.stop();
    clearTimeout(state.attributeTimer);
    if (state.scheduler) state.scheduler.stop();
    if (state.attributeScheduler) state.attributeScheduler.stop();
    if (state.observer) state.observer.stop();
    if (state.channel) state.channel.close(); // aborts requests still running, on the server too
    if (state.renderer) state.renderer.restoreAll();
    if (state.attributeApplier) state.attributeApplier.restoreAll();
    state.navigationWatcher = null;
    state.attributeTimer = null;
    state.scheduler = null;
    state.attributeScheduler = null;
    state.observer = null;
    state.channel = null;
    state.changeThrottle = null;
    state.recheckQueued = null;
    state.dynamicChars = 0;
    state.dynamicCollectedChars = 0;
    state.emptyBatchStreak = 0;
    state.renderer = null;
    state.attributeApplier = null;
    state.chrome = null;
    state.profile = null;
    state.profileRequested = false;
    state.previousPairs = [];
    state.lastError = null;
    state.status = 'idle';
    reportProgress();
  }

  // The app changed screen (see page-navigation-watcher): the translation
  // belonged to the view the reader left, so this frame restores and the
  // background tells the other frames of the tab to do the same.
  function handleScreenChange() {
    if (state.status !== 'translated') return;
    restore();
    sendToBackground({ action: 'pageTranslation:navigated' }).catch(() => {});
  }

  // includeChrome: the popup's "also translate menus, header and footer" switch.
  function start({ targetLang, mode, sourceLang, includeChrome }) {
    if (state.status === 'translated') restore();
    state.status = 'translated';
    state.targetLang = targetLang;
    state.sourceLang = sourceLang || null;
    state.mode = mode === 'replace' ? 'replace' : 'bilingual';
    state.channel = pt.createBackgroundRequestChannel();
    state.pageContext = pt.collectPageContext({ sampleChars: 1500 });
    state.renderer = pt.createTranslationRenderer({ mode: state.mode });
    state.changeThrottle = pt.createDynamicChangeThrottle();
    state.recheckQueued = new Set();
    state.dynamicChars = 0;
    state.dynamicCollectedChars = 0;
    state.emptyBatchStreak = 0;
    state.attributeApplier = pt.createAttributeApplier();
    state.previousPairs = [];
    state.profile = null;
    state.profileRequested = false;
    state.lastError = null;
    state.mainRoot = pt.pickMainContentRoot(document);
    // Pages with no article-shaped main content are apps (mail, chat, consoles):
    // their own interface is often already in the target language.
    state.languageFilter = pt.createParagraphLanguageFilter({
      targetLang,
      enabled: state.mainRoot === document.body || pt.isParagraphLanguageFilterHost(location.hostname),
      detect: (text) => chrome.i18n.detectLanguage(text),
    });
    state.chrome = pt.createPageChromeTracker(document, { enabled: !includeChrome });
    pt.ensurePageTranslationStyles(document);

    const segments = assignPriorities(pt.collectSegments(document.body, {
      isNodeTranslated: state.renderer.isTranslatedNode,
      isSkippedElement: state.chrome.isRegion,
      startIndex: state.segmentCounter,
    }));
    state.segmentCounter += segments.length;

    const scheduler = pt.createViewportScheduler({
      translateBatch: translateSegmentBatch,
      batchMaxSegments: BATCH_MAX_SEGMENTS,
      batchMaxChars: BATCH_MAX_CHARS,
      concurrency: CONCURRENCY,
      onProgress: reportProgress,
      onHalt: () => handleSchedulerHalt(scheduler),
    });
    state.scheduler = scheduler;
    scheduler.start(segments);
    state.attributeScheduler = pt.createViewportScheduler({
      translateBatch: translateAttributeBatch,
      batchMaxSegments: BATCH_MAX_SEGMENTS,
      batchMaxChars: BATCH_MAX_CHARS,
      concurrency: 1,
    });
    state.attributeTimer = setTimeout(translateAttributes, ATTRIBUTE_START_DELAY_MS);
    state.observer = pt.createDynamicContentObserver({
      onElementsAdded: handleElementsAdded,
      isOwnNode: (node) => Boolean(state.renderer) && state.renderer.isTranslatedNode(node),
    });
    state.observer.start();
    if (IS_TOP_FRAME) {
      state.navigationWatcher = pt.createPageNavigationWatcher({ onNavigate: handleScreenChange });
      state.navigationWatcher.start();
    }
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
        if (state.status === 'translated') restore();
        sendResponse({ ok: true, status: state.status });
        return false;
      case 'pageTranslation:getState':
        sendResponse({ ok: true, ...progressSnapshot() });
        return false;
      case 'pageTranslation:detectLanguage':
        detectLanguage().then(sendResponse);
        return true;
      default:
        return false;
    }
  });

  pt.controller = { start, restore, getState: () => ({ ...state }) };
})(globalThis.AITranslator);
