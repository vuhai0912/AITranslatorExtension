// Detects translations that spill out of a fixed-height box (a tab strip, a
// menu bar, a promo banner): a box whose content grew past its own height
// after the insertion. Auto-height boxes grow with their content and never
// spill; scrollable boxes, body and html are left alone. The renderer
// measures once per batch, so the page is laid out a few times per batch
// instead of once per segment.
//
// A box can overflow for reasons that have nothing to do with us: a tall
// float (a Wikipedia infobox, a pull quote) sticks out of its container by
// design, so scrollHeight stays above clientHeight no matter what we insert.
// Comparing the two heights alone therefore reports a spill on every article
// with a floated sidebar. What separates a real spill is whether the box
// absorbed the growth: an auto-height box grows its visible height by the
// same amount, a fixed-height one does not grow at all.
(function (ns) {
  const pt = ns.pageTranslation = ns.pageTranslation || {};
  const MAX_DEPTH = 4;
  const SCROLLABLE_RE = /^(auto|scroll|overlay)$/;

  // Parent element, hopping out of an open shadow root through its host.
  function parentBoxOf(element) {
    if (element.parentElement) return element.parentElement;
    const root = typeof element.getRootNode === 'function' ? element.getRootNode() : null;
    return root && root.nodeType === 11 ? root.host : null;
  }

  function isScrollable(element) {
    const view = element.ownerDocument && element.ownerDocument.defaultView;
    if (!view || typeof view.getComputedStyle !== 'function') return false;
    try {
      return SCROLLABLE_RE.test(view.getComputedStyle(element).overflowY || '');
    } catch (_error) {
      return false;
    }
  }

  // The insertion parent and its ancestors (up to MAX_DEPTH levels) that
  // could clip or spill an inserted translation.
  pt.collectSpillBoxes = function collectSpillBoxes(parent) {
    const boxes = [];
    const doc = parent.ownerDocument;
    let element = parent;
    for (let depth = 0; element && element.nodeType === 1 && depth < MAX_DEPTH; depth += 1) {
      if (element === doc.body || element === doc.documentElement) break;
      if (!isScrollable(element)) boxes.push(element);
      element = parentBoxOf(element);
    }
    return boxes;
  };

  // Remembers each box's content and visible height now; spilled() lists the
  // boxes that grew content they could not absorb.
  pt.createSpillWatch = function createSpillWatch(boxes) {
    const baseline = new Map();
    for (const box of boxes) baseline.set(box, { scroll: box.scrollHeight, client: box.clientHeight });
    // A fixed-height box does not grow at all: its visible height is the same
    // before and after. Anything that made room for the translation absorbed
    // it, however much overflow a float leaves behind.
    const grewWithoutMakingRoom = (box) => {
      const before = baseline.get(box);
      return box.scrollHeight > before.scroll + 1 && box.clientHeight <= before.client + 1;
    };
    return {
      spilled: () => boxes.filter((box) => grewWithoutMakingRoom(box) && box.scrollHeight > box.clientHeight + 1),
    };
  };
})(globalThis.AITranslator);
