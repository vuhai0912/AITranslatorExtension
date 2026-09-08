// Node classification shared by the segmenter and the placeholder codec.
// Modelled on Firefox Translations: whole subtrees that must never be
// translated, inline elements that keep flowing text, and "atomic" inline
// elements that are carried through translation untouched as placeholders.
(function (ns) {
  const pt = ns.pageTranslation = ns.pageTranslation || {};

  const SKIP_SUBTREE_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'PRE', 'TEXTAREA', 'SELECT', 'OPTION', 'OPTGROUP',
    'IFRAME', 'OBJECT', 'EMBED', 'CANVAS', 'VIDEO', 'AUDIO', 'HEAD', 'TITLE', 'META', 'LINK', 'BASE',
  ]);
  const ATOMIC_INLINE_TAGS = new Set([
    'CODE', 'KBD', 'SAMP', 'VAR', 'IMG', 'BR', 'WBR', 'SVG', 'MATH', 'INPUT', 'PICTURE',
    'VIDEO', 'AUDIO', 'CANVAS', 'IFRAME', 'OBJECT', 'EMBED', 'TEXTAREA', 'SELECT',
  ]);
  const INLINE_WRAPPER_TAGS = new Set([
    'A', 'ABBR', 'ACRONYM', 'B', 'BDI', 'BDO', 'BIG', 'BUTTON', 'CITE', 'DATA', 'DEL', 'DFN', 'EM', 'FONT',
    'I', 'INS', 'LABEL', 'MARK', 'NOBR', 'Q', 'RP', 'RT', 'RUBY', 'S', 'SMALL', 'SPAN', 'STRONG', 'SUB',
    'SUP', 'TIME', 'TT', 'U',
  ]);
  const OWN_UI_SELECTOR = '#ai-translation, #translate-icon, #hover-translate-tooltip, .ait-translation-block, [data-ait-ignore]';
  const LETTER_RE = /\p{L}/u;
  const INLINE_DISPLAY_RE = /^(inline|contents|ruby)/;
  const FLEX_OR_GRID_DISPLAY_RE = /^(inline-)?(flex|grid)$/;

  function tagOf(element) {
    return element && element.tagName ? element.tagName.toUpperCase() : '';
  }

  pt.hasLetters = function hasLetters(text) {
    return LETTER_RE.test(text || '');
  };

  // Elements whose whole subtree stays untouched (code blocks, forms,
  // opt-outs via translate="no" / .notranslate, our own UI). Hidden content
  // (display:none, hidden, aria-hidden) is translated on purpose: carousels
  // and tabs reveal it later by toggling attributes, which no observer sees.
  pt.isSkippedSubtree = function isSkippedSubtree(element) {
    if (!element || element.nodeType !== 1) return false;
    if (SKIP_SUBTREE_TAGS.has(tagOf(element))) return true;
    if (element.getAttribute('translate') === 'no') return true;
    if (element.classList.contains('notranslate')) return true;
    const editable = element.getAttribute('contenteditable');
    if (editable !== null && editable !== 'false') return true;
    if (typeof element.matches === 'function' && element.matches(OWN_UI_SELECTOR)) return true;
    return false;
  };

  function computedDisplay(element) {
    const view = element.ownerDocument && element.ownerDocument.defaultView;
    if (!view || typeof view.getComputedStyle !== 'function') return '';
    try {
      return view.getComputedStyle(element).display || '';
    } catch (_error) {
      return '';
    }
  }

  // CSS lays out every child of a flex or grid container as a block,
  // whatever its tag (menu links, toolbar buttons).
  pt.isFlexOrGridItem = function isFlexOrGridItem(element) {
    const parent = element && element.parentElement;
    return Boolean(parent) && FLEX_OR_GRID_DISPLAY_RE.test(computedDisplay(parent));
  };

  // Inline by tag unless CSS makes the element a block (a headline link with
  // display:block, a flex item). Unknown or "none" keeps the tag rule so a
  // hidden <a> inside a sentence still travels with its run.
  pt.isInlineElement = function isInlineElement(node) {
    if (!node || node.nodeType !== 1) return false;
    const tag = tagOf(node);
    if (!INLINE_WRAPPER_TAGS.has(tag) && !ATOMIC_INLINE_TAGS.has(tag)) return false;
    if (pt.isFlexOrGridItem(node)) return false;
    const display = computedDisplay(node);
    if (!display || display === 'none') return true;
    return INLINE_DISPLAY_RE.test(display);
  };

  // Inline elements passed through translation as opaque placeholders.
  pt.isAtomicInline = function isAtomicInline(element) {
    if (ATOMIC_INLINE_TAGS.has(tagOf(element))) return true;
    if (pt.isSkippedSubtree(element)) return true;
    return !pt.hasLetters(element.textContent);
  };
})(globalThis.AITranslator);
