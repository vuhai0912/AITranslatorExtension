// Watches the page for content added after translation started (infinite
// scroll, SPA navigation, lazy widgets) and hands the new elements to the
// controller, debounced so bursts of mutations become one rescan.
(function (ns) {
  const pt = ns.pageTranslation = ns.pageTranslation || {};

  pt.createDynamicContentObserver = function createDynamicContentObserver({
    root = document.body,
    debounceMs = 300,
    onElementsAdded,
    MutationObserverImpl = globalThis.MutationObserver,
  }) {
    let observer = null;
    let timer = null;
    let queue = new Set();

    function isOwnBlock(node) {
      return node.nodeType === 1 && (
        node.classList.contains('ait-translation-block') ||
        node.id === 'ait-page-translation-styles' ||
        (typeof node.closest === 'function' && node.closest('.ait-translation-block, [data-ait-ignore], #ai-translation, #translate-icon, #hover-translate-tooltip'))
      );
    }

    function flush() {
      timer = null;
      const elements = [...queue].filter((node) => node.isConnected && !isOwnBlock(node));
      queue = new Set();
      if (elements.length > 0) onElementsAdded(elements);
    }

    function handle(records) {
      for (const record of records) {
        if (record.type !== 'childList') continue;
        for (const node of record.addedNodes) {
          if (node.nodeType === 1 && !isOwnBlock(node)) queue.add(node);
        }
      }
      if (queue.size > 0 && timer === null) timer = setTimeout(flush, debounceMs);
    }

    return {
      start() {
        if (typeof MutationObserverImpl !== 'function' || observer || !root) return;
        observer = new MutationObserverImpl(handle);
        observer.observe(root, { childList: true, subtree: true });
      },
      stop() {
        if (observer) observer.disconnect();
        observer = null;
        clearTimeout(timer);
        timer = null;
        queue = new Set();
      },
    };
  };
})(globalThis.AITranslator);
