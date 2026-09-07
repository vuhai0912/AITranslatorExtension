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

  function tagOf(element) {
    return element && element.tagName ? element.tagName.toUpperCase() : '';
  }

  pt.hasLetters = function hasLetters(text) {
    return LETTER_RE.test(text || '');
  };

  // Elements whose whole subtree stays untouched (code blocks, forms, hidden
  // content, opt-outs via translate="no" / .notranslate, our own UI).
  pt.isSkippedSubtree = function isSkippedSubtree(element) {
    if (!element || element.nodeType !== 1) return false;
    if (SKIP_SUBTREE_TAGS.has(tagOf(element))) return true;
    if (element.getAttribute('translate') === 'no') return true;
    if (element.getAttribute('aria-hidden') === 'true') return true;
    if (element.classList.contains('notranslate')) return true;
    if (element.hasAttribute('hidden')) return true;
    const editable = element.getAttribute('contenteditable');
    if (editable !== null && editable !== 'false') return true;
    if (typeof element.matches === 'function' && element.matches(OWN_UI_SELECTOR)) return true;
    return false;
  };

  pt.isInlineElement = function isInlineElement(node) {
    if (!node || node.nodeType !== 1) return false;
    const tag = tagOf(node);
    return INLINE_WRAPPER_TAGS.has(tag) || ATOMIC_INLINE_TAGS.has(tag);
  };

  // Inline elements passed through translation as opaque placeholders.
  pt.isAtomicInline = function isAtomicInline(element) {
    if (ATOMIC_INLINE_TAGS.has(tagOf(element))) return true;
    if (pt.isSkippedSubtree(element)) return true;
    return !pt.hasLetters(element.textContent);
  };
})(globalThis.AITranslator);
