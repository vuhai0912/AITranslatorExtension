// Receives results from the service worker. Must load last so every handler
// it dispatches to already exists on the namespace.
(function (ns) {
  chrome.runtime.onMessage.addListener((message) => {
    if (!message || typeof message.action !== 'string') return;

    if (message.action === 'showTranslation') {
      ns.showTranslationResult(message);
    } else if (message.action === 'translationFailed') {
      ns.removeTranslateIcon();
      ns.state.translationInProgress = false;
      if (message.userMessage && typeof ns.showInPageNotice === 'function') ns.showInPageNotice(message.userMessage);
    }
  });
})(globalThis.AITranslator);
