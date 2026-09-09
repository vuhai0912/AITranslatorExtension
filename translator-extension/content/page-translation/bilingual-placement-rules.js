// Where a bilingual translation goes relative to its original run.
//   inline (same line, after the original): short labels (at most 24
//     characters and 4 words, Immersive Translate's thresholds) so menus,
//     tabs, buttons and list links keep their height; text sitting directly
//     in a flex or grid container (a block there would become a sibling item
//     beside the text, not below it); inline elements that share their line
//     with other text (a link inside a sentence).
//   block (own line below): everything else, including an inline element
//     that is alone on its line (a bold sub-heading in its own <p>).
(function (ns) {
  const pt = ns.pageTranslation = ns.pageTranslation || {};
  const INLINE_MAX_CHARS = 24;
  const INLINE_MAX_WORDS = 4;
  const OWN_UI_SELECTOR = '.ait-translation-block, [data-ait-ignore]';

  pt.isShortLabel = function isShortLabel(text) {
    const plain = pt.stripPlaceholderTags(text || '').trim();
    return plain.length <= INLINE_MAX_CHARS && plain.split(/\s+/).filter(Boolean).length <= INLINE_MAX_WORDS;
  };

  // Text sharing the line with `element`: non-blank text nodes and inline
  // elements beside it, ignoring what we inserted ourselves.
  function hasInlineSiblingText(element) {
    const siblings = element.parentNode ? element.parentNode.childNodes : [];
    for (const node of siblings) {
      if (node === element) continue;
      if (node.nodeType === 3) {
        if (node.data.trim()) return true;
        continue;
      }
      if (node.nodeType !== 1 || node.matches(OWN_UI_SELECTOR) || !pt.isInlineElement(node)) continue;
      if (pt.hasLetters(node.textContent)) return true;
    }
    return false;
  }

  // Walks up through inline ancestors so a nested <b><i> inside a sentence
  // still counts as in-sentence.
  function inlineChainSharesLine(parent) {
    let element = parent;
    while (element && element.nodeType === 1 && pt.isInlineElement(element)) {
      if (hasInlineSiblingText(element)) return true;
      element = element.parentNode;
    }
    return false;
  }

  // parent: the element the translation is inserted into (the run's parent).
  pt.rendersInline = function rendersInline(segment, parent) {
    if (pt.isShortLabel(segment.text)) return true;
    if (pt.isFlexOrGridContainer(parent)) return true;
    return inlineChainSharesLine(parent);
  };
})(globalThis.AITranslator);
