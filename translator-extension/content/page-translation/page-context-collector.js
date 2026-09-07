// Cheap page context sent to the server: title, description, headings and a
// text excerpt of the main content. Used for the page profile (pass 1) and as
// light context for every batch (pass 2). No model call happens here.
(function (ns) {
  const pt = ns.pageTranslation = ns.pageTranslation || {};
  const MAIN_CONTENT_SELECTORS = ['main', 'article', '[role="main"]', '#content', '#main', '.content', '.post', '.article'];
  const MAIN_CONTENT_MIN_CHARS = 200;
  const MAX_HEADINGS = 12;
  const MAX_HEADING_CHARS = 200;
  const MAX_TITLE_CHARS = 300;
  const MAX_DESCRIPTION_CHARS = 500;

  // Text of a subtree in document order, skipping scripts, code blocks,
  // hidden content and our own UI (same rules as the segmenter).
  pt.extractVisibleText = function extractVisibleText(root, maxChars) {
    const doc = root.ownerDocument || root;
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (node.nodeType === 1) return pt.isSkippedSubtree(node) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
        return node.data.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      },
    });
    const parts = [];
    let length = 0;
    let node;
    while ((node = walker.nextNode())) {
      const piece = node.data.replace(/\s+/g, ' ').trim();
      if (!piece) continue;
      parts.push(piece);
      length += piece.length + 1;
      if (length >= maxChars) break;
    }
    return parts.join(' ').slice(0, maxChars).trim();
  };

  // The element most likely to hold the article body; body when unsure.
  function pickMainContentRoot(doc) {
    for (const selector of MAIN_CONTENT_SELECTORS) {
      const candidate = doc.querySelector(selector);
      if (candidate && pt.extractVisibleText(candidate, MAIN_CONTENT_MIN_CHARS * 2).length >= MAIN_CONTENT_MIN_CHARS) {
        return candidate;
      }
    }
    return doc.body;
  }
  pt.pickMainContentRoot = pickMainContentRoot;

  pt.collectPageContext = function collectPageContext({ sampleChars = 1500 } = {}) {
    const doc = document;
    const description = doc.querySelector('meta[name="description"]');
    const headings = Array.from(doc.querySelectorAll('h1, h2'))
      .map((heading) => heading.textContent.replace(/\s+/g, ' ').trim().slice(0, MAX_HEADING_CHARS))
      .filter(Boolean)
      .slice(0, MAX_HEADINGS);

    return {
      url: location.href,
      title: (doc.title || '').trim().slice(0, MAX_TITLE_CHARS),
      metaDescription: ((description && description.getAttribute('content')) || '').trim().slice(0, MAX_DESCRIPTION_CHARS),
      headings,
      lang: (doc.documentElement.getAttribute('lang') || '').trim(),
      sample: pt.extractVisibleText(pickMainContentRoot(doc), sampleChars),
    };
  };
})(globalThis.AITranslator);
