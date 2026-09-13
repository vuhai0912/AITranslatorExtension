// Translatable attributes (alt, placeholder, button values, title, aria-label).
// They are collected as plain-text segments anchored on their element (so the
// viewport scheduler sends only those of visible elements), translated in
// low-priority batches, and written back with the originals remembered for restore.
(function (ns) {
  const pt = ns.pageTranslation = ns.pageTranslation || {};
  const ELEMENT_SELECTOR = [
    'img[alt]', 'area[alt]', 'input[placeholder]', 'textarea[placeholder]',
    'input[type="button"][value]', 'input[type="submit"][value]', 'input[type="reset"][value]',
    '[title]', '[aria-label]',
  ].join(', ');
  const ATTRIBUTE_ORDER = ['alt', 'placeholder', 'value', 'title', 'aria-label'];
  const VALUE_ATTRIBUTE_TYPES = new Set(['button', 'submit', 'reset']);
  const MAX_ATTRIBUTE_CHARS = 300;

  function attributeApplies(element, attribute) {
    const tag = element.tagName.toUpperCase();
    if (attribute === 'alt') return tag === 'IMG' || tag === 'AREA';
    if (attribute === 'placeholder') return tag === 'INPUT' || tag === 'TEXTAREA';
    if (attribute === 'value') return tag === 'INPUT' && VALUE_ATTRIBUTE_TYPES.has((element.getAttribute('type') || '').toLowerCase());
    return true;
  }

  function insideSkippedSubtree(element, isSkippedElement) {
    let current = element;
    while (current) {
      if (current.nodeType === 1 && (pt.isSkippedSubtree(current) || isSkippedElement(current))) return true;
      const parent = current.parentNode;
      current = parent && parent.nodeType === 11 ? parent.host : parent; // hop out of shadow roots
    }
    return false;
  }

  pt.collectAttributeSegments = function collectAttributeSegments(root, {
    idPrefix = 'a', startIndex = 1, isApplied = () => false, isSkippedElement = () => false,
  } = {}) {
    const segments = [];
    let counter = startIndex;
    for (const element of root.querySelectorAll(ELEMENT_SELECTOR)) {
      if (element.hasAttribute('data-ait-title')) continue; // tooltip we attached ourselves
      if (insideSkippedSubtree(element, isSkippedElement)) continue;
      for (const attribute of ATTRIBUTE_ORDER) {
        if (!element.hasAttribute(attribute) || !attributeApplies(element, attribute)) continue;
        if (isApplied(element, attribute)) continue;
        const text = (element.getAttribute(attribute) || '').replace(/\s+/g, ' ').trim();
        if (!pt.hasLetters(text) || text.length > MAX_ATTRIBUTE_CHARS) continue;
        segments.push({ id: `${idPrefix}${counter}`, element, anchor: element, attribute, text });
        counter += 1;
      }
    }
    return segments;
  };

  pt.createAttributeApplier = function createAttributeApplier() {
    const applied = new Map(); // element -> Map(attribute -> original value)

    function apply(segment, text) {
      const { element, attribute } = segment;
      let attributes = applied.get(element);
      if (!attributes) {
        attributes = new Map();
        applied.set(element, attributes);
      }
      if (!attributes.has(attribute)) attributes.set(attribute, element.getAttribute(attribute));
      element.setAttribute(attribute, text);
    }

    function isApplied(element, attribute) {
      const attributes = applied.get(element);
      return Boolean(attributes && attributes.has(attribute));
    }

    function restoreAll() {
      for (const [element, attributes] of applied) {
        for (const [attribute, original] of attributes) {
          if (original === null) element.removeAttribute(attribute);
          else element.setAttribute(attribute, original);
        }
      }
      applied.clear();
    }

    return { apply, isApplied, restoreAll };
  };
})(globalThis.AITranslator);
