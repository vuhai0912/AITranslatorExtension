// Site chrome is left untranslated, like Immersive Translate's default "main
// area" mode: every <nav> and the last <footer> always (menus and footers
// hold labels the reader rarely needs, and a translation under each label
// doubles fixed-height bars), and the first <header> unless it carries real
// text (a paragraph-length text node, or more than 1000 characters / 200
// words of visible text), so an article header with its lede is still
// translated. ARIA landmark roles count like the tags. Hover lookup keeps
// working inside chrome.
(function (ns) {
  const pt = ns.pageTranslation = ns.pageTranslation || {};
  const HEADER_SELECTOR = 'header, [role="banner"]';
  const NAV_SELECTOR = 'nav, [role="navigation"]';
  const FOOTER_SELECTOR = 'footer, [role="contentinfo"]';
  const LANDMARK_SELECTOR = `${HEADER_SELECTOR}, ${NAV_SELECTOR}, ${FOOTER_SELECTOR}`;
  const REGION_MAX_CHARS = 1000;
  const REGION_MAX_WORDS = 200;
  const PARAGRAPH_MIN_CHARS = 67;
  const PARAGRAPH_MIN_CJK_CHARS = 12;
  const NON_ASCII_RE = /[^\x00-\x7f]/;
  const CJK_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/;
  const SHOW_TEXT = 4;

  const wordCount = (text) => text.split(/\s+/).filter(Boolean).length;

  // innerText leaves out hidden mega menus; jsdom offers textContent only.
  function visibleText(element) {
    const text = typeof element.innerText === 'string' ? element.innerText : element.textContent;
    return (text || '').trim();
  }

  function isSmallRegion(text) {
    if (text.length <= REGION_MAX_CHARS) return true;
    return !NON_ASCII_RE.test(text) && wordCount(text) <= REGION_MAX_WORDS;
  }

  // A sentence-length text node means content, not a menu. The copyright
  // line is the one long line a site header may carry.
  function readsLikeParagraph(text) {
    if (text.includes('Copyright')) return false;
    if (text.length >= PARAGRAPH_MIN_CHARS) return true;
    return CJK_RE.test(text) && text.length >= PARAGRAPH_MIN_CJK_CHARS;
  }

  function hasParagraphText(element) {
    const walker = element.ownerDocument.createTreeWalker(element, SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (pt.isSkippedSubtree(node.parentElement)) continue;
      if (readsLikeParagraph(node.data.trim())) return true;
    }
    return false;
  }

  // Headers only: a header that reads like content is translated.
  function isChromeHeader(element) {
    const text = visibleText(element);
    if (!pt.hasLetters(text)) return false;
    return isSmallRegion(text) && !hasParagraphText(element);
  }

  pt.findPageChromeElements = function findPageChromeElements(doc = document) {
    const regions = [];
    const consider = (element, always) => {
      if (regions.some((region) => region.contains(element))) return; // nav inside a skipped header
      if (always || isChromeHeader(element)) regions.push(element);
    };
    const header = doc.querySelector(HEADER_SELECTOR);
    if (header) consider(header, false);
    for (const nav of doc.querySelectorAll(NAV_SELECTOR)) consider(nav, true);
    const footers = doc.querySelectorAll(FOOTER_SELECTOR);
    if (footers.length > 0) consider(footers[footers.length - 1], true);
    return regions;
  };

  // Keeps the chrome list valid across SPA re-renders: re-detects when a
  // region left the DOM or the mutation observer reports a new landmark.
  // enabled: false is the "translate the whole page" switch, nothing is chrome.
  pt.createPageChromeTracker = function createPageChromeTracker(doc = document, { enabled = true } = {}) {
    let regions = enabled ? pt.findPageChromeElements(doc) : [];
    const bringsLandmark = (element) => typeof element.matches === 'function'
      && (element.matches(LANDMARK_SELECTOR) || Boolean(element.querySelector(LANDMARK_SELECTOR)));
    return {
      regions: () => regions,
      isRegion: (element) => regions.includes(element),
      contains: (element) => regions.some((region) => region.contains(element)),
      noteElementsAdded(elements) {
        if (!enabled) return;
        if (regions.some((region) => !region.isConnected) || elements.some(bringsLandmark)) {
          regions = pt.findPageChromeElements(doc);
        }
      },
    };
  };
})(globalThis.AITranslator);
