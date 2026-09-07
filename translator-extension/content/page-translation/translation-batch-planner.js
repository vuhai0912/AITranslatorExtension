// Groups segments into request-sized batches, preserving document order.
// An oversized segment travels alone; the server enforces its own ceilings.
(function (ns) {
  const pt = ns.pageTranslation = ns.pageTranslation || {};

  pt.planBatches = function planBatches(segments, { maxSegments = 25, maxChars = 4000 } = {}) {
    const batches = [];
    let current = [];
    let currentChars = 0;

    for (const segment of segments) {
      const length = segment.text.length;
      const full = current.length >= maxSegments || currentChars + length > maxChars;
      if (current.length > 0 && full) {
        batches.push(current);
        current = [];
        currentChars = 0;
      }
      current.push(segment);
      currentChars += length;
    }
    if (current.length > 0) batches.push(current);
    return batches;
  };
})(globalThis.AITranslator);
