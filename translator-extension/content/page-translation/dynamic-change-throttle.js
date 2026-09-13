// Decides what to do with an element the mutation observer reported, so an
// app whose text ticks (relative timestamps, unread counts, live scores) does
// not turn into an endless stream of translations.
//
// Mirrors the two guards Immersive Translate uses for dynamic content:
//   - paragraphStableWindow: an element that changed again moments ago is
//     still being rendered, so it is delayed rather than translated mid-write.
//   - repeatTranslateNum: an element translated more than a few times is a
//     ticker, and is dropped for good. The count runs for the life of the
//     element, as theirs does: a window that forgives old repeats lets a
//     one-second ticker come back every window forever. They keep this
//     per-site and off by default; we have no per-site rule set, so it is on
//     everywhere with a cap loose enough that real edits are never affected.
(function (ns) {
  const pt = ns.pageTranslation = ns.pageTranslation || {};
  const FINGERPRINT_MAX_CHARS = 400;

  // What the element says in the page's own words: our inserted translations
  // are left out, so an element reported again without a real edit compares
  // equal. Breadth-first with a character budget keeps the walk cheap even on
  // an app-sized container.
  pt.sourceFingerprint = function sourceFingerprint(element) {
    let text = '';
    const queue = [element];
    while (queue.length > 0 && text.length < FINGERPRINT_MAX_CHARS) {
      const node = queue.shift();
      for (const child of node.childNodes) {
        if (text.length >= FINGERPRINT_MAX_CHARS) break;
        if (child.nodeType === 3) { text += child.data; continue; }
        if (child.nodeType !== 1) continue;
        if (child.classList && child.classList.contains('ait-translation-block')) continue;
        if (typeof child.hasAttribute === 'function' && child.hasAttribute('data-ait-ignore')) continue;
        queue.push(child);
      }
    }
    return text.replace(/\s+/g, ' ').trim().slice(0, FINGERPRINT_MAX_CHARS);
  };

  pt.createDynamicChangeThrottle = function createDynamicChangeThrottle({
    stableWindowMs = 500,
    maxRepeats = 5,
    now = () => Date.now(),
  } = {}) {
    const records = new WeakMap(); // element -> { text, changedAt, translations }

    function recordFor(element) {
      let record = records.get(element);
      if (!record) {
        record = { text: null, changedAt: 0, translations: 0 };
        records.set(element, record);
      }
      return record;
    }

    // 'translate' send it now | 'delay' ask again once it settles | 'skip' leave it alone
    function verdict(element, text) {
      const record = recordFor(element);
      const at = now();

      if (record.translations >= maxRepeats) return 'skip'; // a ticker, not prose
      if (record.text === text) return 'skip'; // reported again without changing
      if (record.changedAt && at - record.changedAt < stableWindowMs) {
        record.changedAt = at; // still moving: every change restarts the window
        return 'delay';
      }

      record.text = text;
      record.changedAt = at;
      record.translations += 1;
      return 'translate';
    }

    return { verdict };
  };
})(globalThis.AITranslator);
