// Writes translations into the page and takes them out again.
//   bilingual: a <span class="ait-translation-block"> is inserted right after
//              the segment's run, inside the same container (inherits fonts).
//   replace:   the run is swapped for the translation; the original nodes are
//              kept in memory so "show original" is instant and exact.
// Inline elements are always cloned; originals are never mutated.
(function (ns) {
  const pt = ns.pageTranslation = ns.pageTranslation || {};
  const BLOCK_CLASS = 'ait-translation-block';
  // Labels up to this length inside flex/grid items (menu links, toolbar
  // buttons, tags) are swapped in place even in bilingual mode: a horizontal
  // menu has no room for a second line and a doubled label wraps the bar.
  const COMPACT_LABEL_MAX_CHARS = 40;

  pt.createTranslationRenderer = function createTranslationRenderer({ mode = 'bilingual' } = {}) {
    let translatedNodes = new WeakSet();
    let translatedCount = 0;
    const insertedBlocks = [];
    const replacements = []; // { parent, originals, inserted }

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

    function documentOf(segment) {
      return segment.container.ownerDocument || document;
    }

    function buildContent(segment, translation) {
      const decoded = pt.decodeTranslatedText(translation.text, segment.placeholders, { clone: true });
      if (decoded) return decoded;
      const fragment = documentOf(segment).createDocumentFragment();
      fragment.appendChild(documentOf(segment).createTextNode(pt.stripPlaceholderTags(translation.text)));
      return fragment;
    }

    function insertionPoint(segment) {
      const last = segment.nodes[segment.nodes.length - 1];
      return { parent: last.parentNode || segment.container, anchor: last.nextSibling };
    }

    function isCompactLabel(segment) {
      const { parent } = insertionPoint(segment);
      if (!parent || parent.nodeType !== 1 || !pt.isFlexOrGridItem(parent)) return false;
      return pt.stripPlaceholderTags(segment.text).trim().length <= COMPACT_LABEL_MAX_CHARS;
    }

    // Inside an inline container (a link in a sentence) the translation stays
    // on the same line; the CSS reads this flag.
    function rendersInline(parent) {
      return Boolean(parent) && parent.nodeType === 1 && pt.isInlineElement(parent);
    }

    function renderBilingual(segment, translation) {
      const block = documentOf(segment).createElement('span');
      block.className = BLOCK_CLASS;
      block.dataset.aitId = segment.id;
      block.dataset.aitSource = translation.source || 'ai';
      block.setAttribute('translate', 'no');
      block.appendChild(buildContent(segment, translation));
      const { parent, anchor } = insertionPoint(segment);
      if (rendersInline(parent)) block.setAttribute('data-ait-inline', '');
      parent.insertBefore(block, anchor);
      insertedBlocks.push(block);
    }

    function renderReplace(segment, translation) {
      const fragment = buildContent(segment, translation);
      const inserted = [...fragment.childNodes];
      const { parent, anchor } = insertionPoint(segment);
      for (const node of segment.nodes) {
        if (node.parentNode) node.parentNode.removeChild(node);
      }
      parent.insertBefore(fragment, anchor);
      markSubtrees(inserted); // rescans must not translate the translation
      replacements.push({ parent, originals: segment.nodes.slice(), inserted });
    }

    function render(segment, translation) {
      markNodes(segment.nodes);
      translatedCount += 1;
      if (translation.skipped) return;
      if (mode === 'replace' || isCompactLabel(segment)) renderReplace(segment, translation);
      else renderBilingual(segment, translation);
    }

    function restoreAll() {
      for (const block of insertedBlocks) block.remove();
      insertedBlocks.length = 0;

      for (const { parent, originals, inserted } of replacements.reverse()) {
        const anchor = inserted.find((node) => node.parentNode === parent) || null;
        for (const original of originals) parent.insertBefore(original, anchor);
        for (const node of inserted) {
          if (node.parentNode) node.parentNode.removeChild(node);
        }
      }
      replacements.length = 0;
      translatedNodes = new WeakSet();
      translatedCount = 0;
    }

    return {
      mode,
      render,
      restoreAll,
      isTranslatedNode: (node) => translatedNodes.has(node),
      translatedCount: () => translatedCount,
    };
  };
})(globalThis.AITranslator);
