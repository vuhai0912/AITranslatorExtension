// Decides which segments are sent when. Like Immersive Translate, only what is
// on screen or up to two screens below it is sent: hidden content (the inbox
// behind an opened mail, a closed tab panel) and text far down the page wait
// until they are scrolled or toggled into view, which the IntersectionObserver
// reports. Visible segments go by priority, then document order.
// A batch that fails with a retry delay (rate limit, transient error) pauses
// the whole scheduler for that delay and is retried first, up to 3 attempts.
// The scheduler halts, sending nothing more, after a failure that carries no
// retry delay or after three failed attempts in a row: every further batch
// would fail the same way and still cost a request.
(function (ns) {
  const pt = ns.pageTranslation = ns.pageTranslation || {};
  const MAX_ATTEMPTS = 3;
  const MAX_FAILURE_STREAK = 3;

  pt.createViewportScheduler = function createViewportScheduler({
    translateBatch,
    batchMaxSegments = 25,
    batchMaxChars = 4000,
    concurrency = 3,
    // Two screens below the fold and none above, matching Immersive Translate's
    // visibleObserverScreens [0, 0, 2, 0]: what the reader has already scrolled
    // past does not need translating ahead of time.
    rootMargin = '0px 0px 200% 0px',
    // Same look-ahead inside scroll containers (Gmail's message list, most app
    // layouts), which rootMargin does not reach. Chrome 120+; ignored before.
    scrollMargin = rootMargin,
    initialDelayMs = 150, // give IntersectionObserver a moment to report what is visible before the first batch
    IntersectionObserverImpl = globalThis.IntersectionObserver,
    onProgress,
    onHalt, // (error) called once, when the scheduler gives up
  }) {
    let pending = new Map(); // id -> segment, insertion order == dispatch order within a priority
    const visible = new Set(); // ids of pending segments inside the look-ahead area
    const anchorToIds = new Map();
    const attempts = new Map(); // id -> failed attempts
    const everythingVisible = typeof IntersectionObserverImpl !== 'function';
    let observer = null;
    let initialTimer = null;
    let resumeTimer = null;
    let pausedUntil = 0;
    let inFlight = 0; // batches
    let sending = 0; // segments inside those batches
    let done = 0;
    let total = 0;
    let failureStreak = 0; // failed attempts since the last success, one per outage
    let halted = false;
    let stopped = false;

    const priorityOf = (segment) => (typeof segment.priority === 'number' ? segment.priority : 1);
    // queued: pending segments that are visible, i.e. about to be sent.
    const stats = () => ({
      total,
      done,
      inFlight,
      sending,
      pending: pending.size,
      queued: visible.size,
      pausedUntil: pausedUntil > Date.now() ? pausedUntil : 0,
      halted,
    });

    // "Intersecting" with an empty rectangle is not something the reader can
    // see: everything inside a collapsed iframe (Gmail keeps its app launcher
    // at height 0) is reported that way.
    function isOnScreen(entry) {
      if (!entry.isIntersecting) return false;
      const rect = entry.intersectionRect;
      return !rect || (rect.width > 0 && rect.height > 0);
    }

    function handleEntries(entries) {
      for (const entry of entries) {
        const ids = anchorToIds.get(entry.target);
        if (!ids) continue;
        const onScreen = isOnScreen(entry);
        for (const id of ids) {
          if (!pending.has(id)) continue;
          if (onScreen) visible.add(id);
          else visible.delete(id);
        }
      }
      pump();
    }

    function ensureObserver() {
      if (observer || everythingVisible) return;
      observer = new IntersectionObserverImpl(handleEntries, { rootMargin, scrollMargin });
    }

    function register(segments) {
      ensureObserver();
      for (const segment of segments) {
        if (pending.has(segment.id)) continue;
        pending.set(segment.id, segment);
        total += 1;
        if (everythingVisible || !segment.anchor) {
          visible.add(segment.id);
          continue;
        }
        let ids = anchorToIds.get(segment.anchor);
        if (!ids) {
          ids = new Set();
          anchorToIds.set(segment.anchor, ids);
          observer.observe(segment.anchor);
        }
        ids.add(segment.id);
      }
    }

    function releaseAnchor(segment) {
      const ids = anchorToIds.get(segment.anchor);
      if (!ids) return;
      ids.delete(segment.id);
      if (ids.size === 0) {
        anchorToIds.delete(segment.anchor);
        if (observer) observer.unobserve(segment.anchor);
      }
    }

    function nextBatch() {
      const byPriority = (a, b) => priorityOf(a) - priorityOf(b); // stable sort keeps document order within a priority
      const candidates = [...pending.values()].filter((segment) => visible.has(segment.id)).sort(byPriority);
      if (candidates.length === 0) return null;
      const [batch] = pt.planBatches(candidates, { maxSegments: batchMaxSegments, maxChars: batchMaxChars });
      return batch || null;
    }

    function halt(error) {
      halted = true;
      pausedUntil = 0;
      clearTimeout(resumeTimer);
      resumeTimer = null;
      if (onHalt) onHalt(error);
    }

    // Puts a failed batch back at the head of the queue (still "visible" so it
    // keeps precedence) and pauses dispatching until the retry delay elapses.
    // Batches failing together inside one pause are the same outage and count
    // once towards the failure streak.
    function handleBatchFailure(batch, error) {
      if (stopped || halted) {
        done += batch.length;
        return;
      }
      const retryAfterMs = error && Number(error.retryAfterMs);
      if (pausedUntil <= Date.now()) failureStreak += 1;
      if (!retryAfterMs || retryAfterMs <= 0 || failureStreak >= MAX_FAILURE_STREAK) {
        done += batch.length;
        halt(error);
        return;
      }
      const retryable = [];
      for (const segment of batch) {
        const count = (attempts.get(segment.id) || 0) + 1;
        attempts.set(segment.id, count);
        if (count < MAX_ATTEMPTS) retryable.push(segment);
      }
      done += batch.length - retryable.length;
      if (retryable.length === 0) return;

      const requeued = new Map(retryable.map((segment) => [segment.id, segment]));
      for (const [id, segment] of pending) requeued.set(id, segment);
      pending = requeued;
      for (const segment of retryable) visible.add(segment.id);
      pausedUntil = Math.max(pausedUntil, Date.now() + retryAfterMs);
    }

    function scheduleResume(delayMs) {
      if (resumeTimer !== null) return;
      resumeTimer = setTimeout(() => {
        resumeTimer = null;
        pump();
      }, delayMs);
    }

    function pump() {
      if (stopped || halted) return;
      const remainingPause = pausedUntil - Date.now();
      if (remainingPause > 0) {
        scheduleResume(remainingPause);
        return;
      }
      while (inFlight < concurrency) {
        const batch = nextBatch();
        if (!batch) return;
        for (const segment of batch) {
          pending.delete(segment.id);
          visible.delete(segment.id);
          releaseAnchor(segment);
        }
        inFlight += 1;
        sending += batch.length;
        Promise.resolve()
          .then(() => translateBatch(batch))
          .then(
            () => { failureStreak = 0; done += batch.length; },
            (error) => handleBatchFailure(batch, error)
          )
          .then(() => {
            inFlight -= 1;
            sending -= batch.length;
            if (onProgress) onProgress(stats());
            pump();
          });
      }
    }

    function start(segments) {
      register(segments);
      clearTimeout(initialTimer);
      initialTimer = setTimeout(() => { initialTimer = null; pump(); }, initialDelayMs);
    }

    function addSegments(segments) {
      register(segments);
      pump();
    }

    function stop() {
      stopped = true;
      clearTimeout(initialTimer);
      clearTimeout(resumeTimer);
      resumeTimer = null;
      if (observer) observer.disconnect();
      pending.clear();
      visible.clear();
      anchorToIds.clear();
    }

    return { start, addSegments, stop, stats };
  };
})(globalThis.AITranslator);
