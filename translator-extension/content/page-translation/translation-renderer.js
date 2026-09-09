// Writes translations into the page and takes them out again.
//   bilingual: a <span class="ait-translation-block"> goes right after the
//              segment's run, inside the same container (its shape comes
//              from translation-block-builder, inline vs block from
//              bilingual-placement-rules). Blocks that spill out of a
//              fixed-height box (translation-layout-guard) are swapped for
//              in-place replacements; when even those do not fit, the
//              original stays and carries the translation as a tooltip.
//   replace:   the run is swapped for the translation; the original nodes are
//              kept in memory so "show original" is instant and exact.
//   pending:   a small spinner sits after the run while its batch is in
//              flight; render, clearPending and restoreAll remove it.
// Inline elements are always cloned; originals are never mutated.
(function (ns) {
  const pt = ns.pageTranslation = ns.pageTranslation || {};
  const PENDING_CLASS = 'ait-translation-pending';

  pt.createTranslationRenderer = function createTranslationRenderer({ mode = 'bilingual' } = {}) {
    let translatedNodes = new WeakSet();
    let translatedCount = 0;
    const insertedBlocks = [];
    const replacements = []; // { parent, originals, inserted }
    const tooltips = []; // elements that got a title attribute from us
    const pendingSpinners = new Map(); // segment id -> spinner element

    function markNodes(nodes) {
      for (const node of nodes) translatedNodes.add(node);
    }

    // Marks a node and everything below it (cloned inline elements carry
    // their own text nodes, which a rescan would otherwise translate again).
    function markSubtrees(nodes) {
      for (const node of nodes) {
        translatedNodes.add(node);
        if (node.childNodes) markSubtrees(node.childNodes);
      }
    }

    function lastNodeOf(segment) {
      return segment.nodes[segment.nodes.length - 1];
    }

    function insertionPoint(segment) {
      const last = lastNodeOf(segment);
      return { parent: last.parentNode || segment.container, anchor: last.nextSibling };
    }

    function renderReplace(segment, translation) {
      const fragment = pt.buildTranslationContent(segment, translation);
      const inserted = [...fragment.childNodes];
      const { parent, anchor } = insertionPoint(segment);
      for (const node of segment.nodes) {
        if (node.parentNode) node.parentNode.removeChild(node);
      }
      parent.insertBefore(fragment, anchor);
      markSubtrees(inserted); // rescans must not translate the translation
      const record = { parent, originals: segment.nodes.slice(), inserted };
      replacements.push(record);
      return record;
    }

    function undoReplacement(record) {
      const { parent, originals, inserted } = record;
      const anchor = inserted.find((node) => node.parentNode === parent) || null;
      for (const original of originals) parent.insertBefore(original, anchor);
      for (const node of inserted) {
        if (node.parentNode) node.parentNode.removeChild(node);
      }
      const index = replacements.indexOf(record);
      if (index >= 0) replacements.splice(index, 1);
    }

    // No room even for the label alone: the original stays and its element
    // gets the translation as a native tooltip (hover lookup works too).
    function attachTooltip(segment, translation) {
      const { parent } = insertionPoint(segment);
      if (!parent || parent.nodeType !== 1 || parent.hasAttribute('title')) return;
      parent.setAttribute('title', pt.stripPlaceholderTags(translation.text));
      parent.setAttribute('data-ait-title', '');
      tooltips.push(parent);
    }

    // The blocks of one batch go in together and the page is measured once.
    // Blocks inside a box that spilled are swapped for in-place replacements;
    // if the box still spills, those originals are put back with a tooltip.
    function renderBilingualBatch(entries) {
      const placements = [];
      const boxes = new Set();
      for (const { segment, translation } of entries) {
        const { parent, anchor } = insertionPoint(segment);
        const block = pt.buildTranslationBlock(segment, translation, { inline: pt.rendersInline(segment, parent) });
        const spillBoxes = pt.collectSpillBoxes(parent);
        for (const box of spillBoxes) boxes.add(box);
        placements.push({ segment, translation, block, parent, anchor, boxes: spillBoxes });
      }
      const watch = pt.createSpillWatch([...boxes]);
      for (const placement of placements) placement.parent.insertBefore(placement.block, placement.anchor);
      const inSpilledBox = (placement, spilled) => placement.boxes.some((box) => spilled.includes(box));
      let spilled = watch.spilled();
      const swapped = [];
      for (const placement of placements) {
        if (!inSpilledBox(placement, spilled)) {
          insertedBlocks.push(placement.block);
          continue;
        }
        placement.block.remove();
        swapped.push({ placement, record: renderReplace(placement.segment, placement.translation) });
      }
      if (swapped.length === 0) return;
      spilled = watch.spilled();
      for (const { placement, record } of swapped) {
        if (!inSpilledBox(placement, spilled)) continue;
        undoReplacement(record);
        attachTooltip(placement.segment, placement.translation);
      }
    }

    // Loading indicator right after the run of each segment whose batch was
    // just sent. Runs that left the document meanwhile (SPA re-render) get
    // none. Own-UI attributes keep the segmenter and the observer away.
    function markPending(segments) {
      for (const segment of segments) {
        const last = lastNodeOf(segment);
        if (pendingSpinners.has(segment.id) || !last || !last.isConnected || !last.parentNode) continue;
        const spinner = (segment.container.ownerDocument || document).createElement('span');
        spinner.className = PENDING_CLASS;
        spinner.setAttribute('data-ait-ignore', '');
        spinner.setAttribute('aria-hidden', 'true');
        spinner.setAttribute('translate', 'no');
        last.parentNode.insertBefore(spinner, last.nextSibling);
        pendingSpinners.set(segment.id, spinner);
      }
    }

    function clearPending(segments) {
      for (const segment of segments) {
        const spinner = pendingSpinners.get(segment.id);
        if (!spinner) continue;
        spinner.remove();
        pendingSpinners.delete(segment.id);
      }
    }

    // entries: [{ segment, translation }] of one batch.
    function renderBatch(entries) {
      const bilingual = [];
      for (const entry of entries) {
        clearPending([entry.segment]); // the spinner sat where the translation goes
        markNodes(entry.segment.nodes);
        translatedCount += 1;
        if (entry.translation.skipped) continue;
        if (mode === 'replace') renderReplace(entry.segment, entry.translation);
        else bilingual.push(entry);
      }
      if (bilingual.length > 0) renderBilingualBatch(bilingual);
    }

    function restoreAll() {
      for (const spinner of pendingSpinners.values()) spinner.remove();
      pendingSpinners.clear();
      for (const block of insertedBlocks) block.remove();
      insertedBlocks.length = 0;
      for (const record of replacements.slice().reverse()) undoReplacement(record);
      for (const element of tooltips) {
        element.removeAttribute('title');
        element.removeAttribute('data-ait-title');
      }
      tooltips.length = 0;
      translatedNodes = new WeakSet();
      translatedCount = 0;
    }

    return {
      mode,
      render: (segment, translation) => renderBatch([{ segment, translation }]),
      renderBatch,
      markPending,
      clearPending,
      restoreAll,
      isTranslatedNode: (node) => translatedNodes.has(node),
      translatedCount: () => translatedCount,
      pendingCount: () => pendingSpinners.size,
    };
  };
})(globalThis.AITranslator);
