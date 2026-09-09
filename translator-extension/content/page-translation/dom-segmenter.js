// Splits a DOM tree into translation segments: a segment is a run of
// consecutive inline nodes inside one block container (a paragraph, a list
// item, loose text between blocks...). Oversized runs are split at sentence
// boundaries; open shadow roots are descended into.
(function (ns) {
  const pt = ns.pageTranslation = ns.pageTranslation || {};
  const DEFAULT_MAX_SEGMENT_CHARS = 1500;
  const SENTENCE_END_RE = /[.!?。！？](?=\s)/g;

  function isBlankText(node) {
    return node.nodeType === 3 && node.data.trim() === '';
  }

  function containsBlockChild(element) {
    for (const child of element.childNodes) {
      if (child.nodeType === 1 && !pt.isInlineElement(child)) return true;
    }
    return false;
  }

  // Cuts a text node in place so each piece is at most `max` characters,
  // preferring sentence ends, then whitespace. Returns the resulting nodes.
  function splitTextNode(textNode, max) {
    const pieces = [];
    let current = textNode;
    while (current.data.length > max) {
      const window = current.data.slice(0, max);
      let cut = -1;
      let match;
      SENTENCE_END_RE.lastIndex = 0;
      while ((match = SENTENCE_END_RE.exec(window))) cut = match.index + 1;
      if (cut <= 0) cut = window.lastIndexOf(' ');
      if (cut <= 0) cut = max;
      const rest = current.splitText(cut);
      pieces.push(current);
      current = rest;
    }
    pieces.push(current);
    return pieces;
  }

  pt.collectSegments = function collectSegments(root, options = {}) {
    const maxSegmentChars = options.maxSegmentChars || DEFAULT_MAX_SEGMENT_CHARS;
    const isNodeTranslated = options.isNodeTranslated || (() => false);
    const isSkippedElement = options.isSkippedElement || (() => false); // page chrome decided by the controller
    const idPrefix = options.idPrefix || 's';
    let counter = options.startIndex || 1;
    const segments = [];

    function addSegment(container, nodes, text, placeholders) {
      segments.push({
        id: `${idPrefix}${counter}`,
        container,
        anchor: container.nodeType === 11 ? container.host : container,
        nodes,
        text,
        placeholders,
      });
      counter += 1;
    }

    function encodedLength(node) {
      return pt.encodeInlineNodes([node]).text.trim().length;
    }

    function isWorthTranslating(text) {
      const plain = pt.stripPlaceholderTags(text);
      return pt.hasLetters(plain) && !pt.isUntranslatableText(plain);
    }

    function pushChunk(container, nodes) {
      const encoded = pt.encodeInlineNodes(nodes);
      const text = encoded.text.trim();
      if (!isWorthTranslating(text)) return;
      addSegment(container, nodes, text, encoded.placeholders);
    }

    // Splits an oversized run: first at node boundaries, then oversized text
    // nodes at sentence ends; oversized inline elements are treated as containers.
    function pushOversizedRun(container, nodes) {
      let chunk = [];
      let chunkLength = 0;
      const flush = () => {
        if (chunk.length) pushChunk(container, chunk);
        chunk = [];
        chunkLength = 0;
      };
      for (const node of nodes) {
        const length = encodedLength(node);
        if (length > maxSegmentChars) {
          flush();
          if (node.nodeType === 3) {
            for (const piece of splitTextNode(node, maxSegmentChars)) pushChunk(container, [piece]);
          } else if (node.nodeType === 1) {
            groupChildren(node, [...node.childNodes]);
          }
          continue;
        }
        if (chunkLength + length > maxSegmentChars) flush();
        chunk.push(node);
        chunkLength += length;
      }
      flush();
    }

    function pushRun(container, nodes) {
      const meaningful = nodes.filter((node) => node.nodeType === 1 || !isBlankText(node));
      if (meaningful.length === 0) return;

      // A run that is just one inline wrapper (e.g. a lone <button> or <span>)
      // is better handled with that element as the container.
      const only = meaningful[0];
      if (meaningful.length === 1 && only.nodeType === 1 && !pt.isAtomicInline(only)) {
        groupChildren(only, [...only.childNodes]);
        return;
      }
      if (meaningful.every((node) => isNodeTranslated(node))) return;

      const encoded = pt.encodeInlineNodes(nodes);
      const text = encoded.text.trim();
      if (!isWorthTranslating(text)) return;
      if (text.length > maxSegmentChars) {
        pushOversizedRun(container, meaningful);
        return;
      }
      addSegment(container, nodes, text, encoded.placeholders);
    }

    function groupChildren(container, childNodes) {
      let run = [];
      const flush = () => {
        if (run.length) pushRun(container, run);
        run = [];
      };
      for (const node of childNodes) {
        if (node.nodeType === 3) {
          run.push(node);
          continue;
        }
        if (node.nodeType !== 1) continue;
        if (pt.isInlineElement(node) && !containsBlockChild(node)) {
          run.push(node);
          continue;
        }
        flush();
        visitBlock(node);
      }
      flush();
    }

    function visitBlock(element) {
      if (pt.isSkippedSubtree(element) || isSkippedElement(element)) return;
      if (element.shadowRoot) groupChildren(element.shadowRoot, [...element.shadowRoot.childNodes]);
      groupChildren(element, [...element.childNodes]);
    }

    if (root.nodeType === 1) visitBlock(root);
    else if (root.nodeType === 11 || root.nodeType === 9) groupChildren(root, [...root.childNodes]);
    return segments;
  };
})(globalThis.AITranslator);
