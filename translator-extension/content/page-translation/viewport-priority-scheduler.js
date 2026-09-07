// Decides which segments are sent when. Visible (and near-visible) segments
// go first; the rest follows by priority and document order until a per-page
// character cap, after which only segments scrolled into view are translated.
// A batch that fails with a retry delay (rate limit, transient error) pauses
// the whole scheduler for that delay and is retried first, up to 3 attempts.
(function (ns) {
  const pt = ns.pageTranslation = ns.pageTranslation || {};
  const MAX_ATTEMPTS = 3;

  pt.createViewportScheduler = function createViewportScheduler({
    translateBatch,
    batchMaxSegments = 25,
    batchMaxChars = 4000,
    concurrency = 3,
    rootMargin = '100% 0px',
    pageCharCap = 60000,
    initialDelayMs = 150, // give IntersectionObserver a moment to report what is visible before the first batch
    IntersectionObserverImpl = globalThis.IntersectionObserver,
    onProgress,
  }) {
    let pending = new Map(); // id -> segment, insertion order == dispatch order within a priority
    const visible = new Set();
    const anchorToIds = new Map();
    const attempts = new Map(); // id -> failed attempts
    const everythingVisible = typeof IntersectionObserverImpl !== 'function';
    let observer = null;
    let initialTimer = null;
    let resumeTimer = null;
    let pausedUntil = 0;
    let inFlight = 0;
    let done = 0;
    let total = 0;
    let translatedChars = 0;
    let stopped = false;

    const priorityOf = (segment) => (typeof segment.priority === 'number' ? segment.priority : 1);
    const stats = () => ({ total, done, inFlight, pending: pending.size, pausedUntil: pausedUntil > Date.now() ? pausedUntil : 0 });

    function handleEntries(entries) {
      for (const entry of entries) {
        const ids = anchorToIds.get(entry.target);
        if (!ids) continue;
        for (const id of ids) {
          if (!pending.has(id)) continue;
          if (entry.isIntersecting) visible.add(id);
          else visible.delete(id);
        }
      }
      pump();
    }

    function ensureObserver() {
      if (observer || everythingVisible) return;
      observer = new IntersectionObserverImpl(handleEntries, { rootMargin });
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
      let candidates = [...pending.values()].filter((segment) => visible.has(segment.id)).sort(byPriority);
      if (candidates.length === 0 && translatedChars < pageCharCap) {
        candidates = [...pending.values()].sort(byPriority);
      }
      if (candidates.length === 0) return null;
      const [batch] = pt.planBatches(candidates, { maxSegments: batchMaxSegments, maxChars: batchMaxChars });
      return batch || null;
    }

    // Puts a failed batch back at the head of the queue (still "visible" so it
    // keeps precedence) and pauses dispatching until the retry delay elapses.
    function handleBatchFailure(batch, error) {
      const retryAfterMs = error && Number(error.retryAfterMs);
      if (!retryAfterMs || retryAfterMs <= 0) {
        done += batch.length;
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
      if (stopped) return;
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
        const chars = batch.reduce((sum, segment) => sum + segment.text.length, 0);
        Promise.resolve()
          .then(() => translateBatch(batch))
          .then(
            () => { translatedChars += chars; done += batch.length; },
            (error) => handleBatchFailure(batch, error)
          )
          .then(() => {
            inFlight -= 1;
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
