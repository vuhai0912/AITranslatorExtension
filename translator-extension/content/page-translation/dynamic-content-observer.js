// Watches the page for content that changes after translation started
// (infinite scroll, SPA navigation, widgets, in-place text updates) and hands
// the affected elements to the controller, debounced so bursts of mutations
// become one rescan. Text-only changes report the parent element, which is
// how frameworks like React update an existing paragraph.
(function (ns) {
  const pt = ns.pageTranslation = ns.pageTranslation || {};
  const OWN_UI_SELECTOR = '.ait-translation-block, [data-ait-ignore], #ai-translation, #translate-icon, #hover-translate-tooltip';

  pt.createDynamicContentObserver = function createDynamicContentObserver({
    root = document.body,
    debounceMs = 300,
    onElementsAdded,
    isOwnNode = () => false, // nodes the renderer inserted (replace mode) are not page changes
    MutationObserverImpl = globalThis.MutationObserver,
  }) {
    let observer = null;
    let timer = null;
    let queue = new Set();

    function isOwnUi(node) {
      return node.nodeType === 1 && (
        node.id === 'ait-page-translation-styles' ||
        (typeof node.closest === 'function' && node.closest(OWN_UI_SELECTOR))
      );
    }

    function enqueue(node) {
      if (!node || node.nodeType !== 1 || isOwnUi(node)) return;
      queue.add(node);
    }

    function flush() {
      timer = null;
      const elements = [...queue].filter((node) => node.isConnected && !isOwnUi(node));
      queue = new Set();
      if (elements.length > 0) onElementsAdded(elements);
    }

    function handle(records) {
      for (const record of records) {
        if (record.type === 'characterData') {
          enqueue(record.target.parentElement);
          continue;
        }
        if (record.type !== 'childList') continue;
        for (const node of record.addedNodes) {
          if (isOwnNode(node)) continue;
          if (node.nodeType === 1) enqueue(node);
          else if (node.nodeType === 3 && node.data.trim()) enqueue(record.target.nodeType === 1 ? record.target : record.target.parentElement);
        }
      }
      if (queue.size > 0 && timer === null) timer = setTimeout(flush, debounceMs);
    }

    return {
      start() {
        if (typeof MutationObserverImpl !== 'function' || observer || !root) return;
        observer = new MutationObserverImpl(handle);
        observer.observe(root, { childList: true, subtree: true, characterData: true });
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
