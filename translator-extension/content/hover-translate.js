// Hover translate: after a short pause over a text element, fetch a quick
// translation and show it in a tooltip. Uses Google's unofficial endpoint for
// speed and zero auth; selection and context-menu translations go through
// the AI Translator backend instead (see background/).
(function (ns) {
  const HOVER_MAX_TEXT_LENGTH = 249;
  const HOVER_DEBOUNCE_MS = 200;
  const TEXT_NODE_HIT_TOLERANCE_PX = 5;
  const HOVER_TARGET_SELECTOR =
    'h1, h2, h3, h4, h5, h6, h7, a, label, b, header, yt-formatted-string, button, section, td, span, p';

  chrome.storage.sync.get(['hoverTranslate', 'blockedSites'], (data) => {
    const blockedSites = data.blockedSites || [];
    const hostname = window.location.hostname;
    if (
      hostname.includes('facebook.com') ||
      blockedSites.some((site) => hostname.includes(site)) ||
      !data.hoverTranslate
    ) {
      return;
    }
    initHoverTranslate();
  });

  function initHoverTranslate() {
    const tooltip = ns.createHoverTooltip();
    let lastHoveredElement = null;
    let translateTimeout = null;
    let lastTranslatedText = { original: '', translated: '' }; // most recent result, reused when re-hovering
    let lastMouseEvent = null;

    function hideTooltip() {
      if (tooltip.hide()) lastHoveredElement = null;
    }

    document.addEventListener('scroll', () => {
      hideTooltip();
    });

    document.addEventListener('mousemove', (event) => {
      lastMouseEvent = event;
      const target = event.target;

      if (ns.isWithinTranslationUI(target)) {
        hideTooltip();
        return;
      }
      if (!(target instanceof Element) || !target.matches(HOVER_TARGET_SELECTOR)) {
        hideTooltip();
        return;
      }
      // Skip spans nested in spans/divs: they are usually fragments, not sentences
      if (
        target.tagName === 'SPAN' &&
        target.parentElement &&
        (target.parentElement.tagName === 'SPAN' || target.parentElement.tagName === 'DIV')
      ) {
        hideTooltip();
        return;
      }

      const text = target.innerText?.trim();
      if (!text || text.length > HOVER_MAX_TEXT_LENGTH) return;

      if (!isMouseOverTextNode(target, event.clientX, event.clientY)) {
        hideTooltip();
        return;
      }

      if (lastHoveredElement === target) {
        tooltip.updatePosition(event);
        return;
      }

      lastHoveredElement = target;
      target.addEventListener('mouseout', handleMouseOut, { once: true });

      if (lastTranslatedText.original === text && lastTranslatedText.translated) {
        tooltip.show(event, lastTranslatedText.translated);
        return;
      }

      clearTimeout(translateTimeout);
      translateTimeout = setTimeout(() => {
        chrome.storage.sync.get(['targetLangCode'], (data) => {
          fetchTranslation(text, data.targetLangCode || 'vi', lastMouseEvent);
        });
      }, HOVER_DEBOUNCE_MS);
    });

    // True when the cursor is over an actual text run of the element (not its padding/whitespace).
    function isMouseOverTextNode(element, mouseX, mouseY) {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, null, false);
      let textNode;
      while ((textNode = walker.nextNode())) {
        if (!textNode.textContent.trim()) continue;
        try {
          const range = document.createRange();
          range.selectNodeContents(textNode);
          const rects = range.getClientRects();
          for (let i = 0; i < rects.length; i += 1) {
            const rect = rects[i];
            if (
              mouseX >= rect.left - TEXT_NODE_HIT_TOLERANCE_PX &&
              mouseX <= rect.right + TEXT_NODE_HIT_TOLERANCE_PX &&
              mouseY >= rect.top - TEXT_NODE_HIT_TOLERANCE_PX &&
              mouseY <= rect.bottom + TEXT_NODE_HIT_TOLERANCE_PX
            ) {
              return true;
            }
          }
        } catch (_error) {
          // Detached node; ignore
        }
      }
      return false;
    }

    document.documentElement.addEventListener('mouseleave', () => {
      hideTooltip();
      clearTimeout(translateTimeout);
      lastHoveredElement = null;
    });

    function handleMouseOut(event) {
      const relatedTarget = event.relatedTarget;
      if (relatedTarget && event.currentTarget.contains(relatedTarget)) {
        return; // moved into a child, still inside
      }
      hideTooltip();
    }

    async function fetchTranslation(text, targetLang, event) {
      try {
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${targetLang}&dt=t&q=${encodeURIComponent(text)}`;
        const response = await fetch(url);
        const result = await response.json();

        const detectedLangRaw = Array.isArray(result) && typeof result[2] === 'string' ? result[2] : null;
        const norm = (s) => (s || '').toLowerCase().split('-')[0];
        if (norm(detectedLangRaw) === norm(targetLang)) {
          // Already in the target language: remember so we do not retry
          lastTranslatedText = { original: text, translated: '' };
          hideTooltip();
          return;
        }

        const translatedText = Array.isArray(result) && Array.isArray(result[0])
          ? result[0]
            .map((part) => (Array.isArray(part) && typeof part[0] === 'string' ? part[0] : ''))
            .join('')
            .trim()
          : '';

        if (translatedText) {
          lastTranslatedText = { original: text, translated: translatedText };
          if (lastHoveredElement && lastHoveredElement.innerText?.trim() === text) {
            tooltip.show(lastMouseEvent || event, translatedText);
          }
        } else {
          lastTranslatedText = { original: text, translated: '' };
          hideTooltip();
        }
      } catch (_error) {
        hideTooltip();
      }
    }
  }
})(globalThis.AITranslator);
