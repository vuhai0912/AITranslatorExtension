// Encodes a run of inline nodes as text with numbered placeholder tags so the
// translator only sees `<i1>...</i1>` (wrapper) and `<i2/>` (atomic) markers,
// and decodes the translated text back into DOM nodes. The server validates
// that the placeholder multiset survives; the client validates structure here.
(function (ns) {
  const pt = ns.pageTranslation = ns.pageTranslation || {};
  const PLACEHOLDER_RE = /<(\/?)i(\d+)(\/?)>/g;

  function collapseWhitespace(text) {
    return text.replace(/\s+/g, ' ');
  }

  pt.encodeInlineNodes = function encodeInlineNodes(nodes) {
    const placeholders = [];
    let text = '';

    function visit(node) {
      if (node.nodeType === 3) {
        text += collapseWhitespace(node.data);
        return;
      }
      if (node.nodeType !== 1) return;
      const token = `i${placeholders.length + 1}`;
      if (pt.isAtomicInline(node)) {
        placeholders.push({ token, element: node, atomic: true });
        text += `<${token}/>`;
        return;
      }
      placeholders.push({ token, element: node, atomic: false });
      text += `<${token}>`;
      for (const child of node.childNodes) visit(child);
      text += `</${token}>`;
    }

    for (const node of nodes) visit(node);
    return { text, placeholders };
  };

  // Returns a DocumentFragment, or null when the translation does not use
  // every placeholder exactly once with correct nesting.
  pt.decodeTranslatedText = function decodeTranslatedText(translated, placeholders, { clone = true } = {}) {
    const doc = (placeholders[0] && placeholders[0].element.ownerDocument) || globalThis.document;
    const byToken = new Map(placeholders.map((p) => [p.token, p]));
    const used = new Set();
    const root = doc.createDocumentFragment();
    const stack = [{ node: root, token: null }];
    const top = () => stack[stack.length - 1].node;
    const appendText = (value) => { if (value) top().appendChild(doc.createTextNode(value)); };

    PLACEHOLDER_RE.lastIndex = 0;
    let last = 0;
    let match;
    while ((match = PLACEHOLDER_RE.exec(translated))) {
      appendText(translated.slice(last, match.index));
      last = PLACEHOLDER_RE.lastIndex;
      const token = `i${match[2]}`;
      const placeholder = byToken.get(token);
      if (!placeholder) return null;

      if (match[3] === '/') {
        if (!placeholder.atomic || used.has(token)) return null;
        used.add(token);
        top().appendChild(clone ? placeholder.element.cloneNode(true) : placeholder.element);
      } else if (match[1] === '/') {
        const closed = stack.pop();
        if (!closed || closed.token !== token) return null;
      } else {
        if (placeholder.atomic || used.has(token)) return null;
        used.add(token);
        const wrapper = clone ? placeholder.element.cloneNode(false) : placeholder.element;
        if (!clone) wrapper.textContent = '';
        top().appendChild(wrapper);
        stack.push({ node: wrapper, token });
      }
    }
    appendText(translated.slice(last));

    if (stack.length !== 1 || used.size !== placeholders.length) return null;
    return root;
  };

  pt.stripPlaceholderTags = function stripPlaceholderTags(text) {
    return String(text).replace(/<\/?i\d+\/?>/g, '');
  };
})(globalThis.AITranslator);
