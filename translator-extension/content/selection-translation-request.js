// Selection icon and context-menu translation. One request per frame at a
// time, over a port opened just for it (the contract of
// shared/text-translation-request.js, which content scripts cannot import): if
// the page goes away the port closes and the service worker aborts the
// request, on the server too. A request with no answer after REPLY_TIMEOUT_MS
// is given up (the server lets the model take up to 120 s, then tries its
// fallback), so a lost reply never leaves the spinner turning and selection
// translation locked on the page.
(function (ns) {
  const PORT_NAME = 'textTranslation:requests';
  const REPLY_TIMEOUT_MS = 150000;
  let current = null; // { port, timer }

  // Returns false when the request was already finished or replaced.
  function end(request) {
    if (current !== request) return false;
    current = null;
    clearTimeout(request.timer);
    ns.state.translationInProgress = false;
    return true;
  }

  function closePort(request) {
    if (!request.port) return;
    try {
      request.port.disconnect(); // the worker aborts whatever is still running for it
    } catch (_error) {
      // already closed
    }
  }

  // Content scripts cannot load the message catalog: errors that come back
  // carry a localized text, and when nothing came back the worker is asked to
  // word one.
  function notify(runtime, error) {
    if (typeof ns.showInPageNotice !== 'function') return;
    if (error && error.userMessage) {
      ns.showInPageNotice(error.userMessage);
      return;
    }
    try {
      Promise.resolve(runtime.sendMessage({ action: 'localizeErrorMessage', code: (error && error.code) || 'TRANSLATION_UNAVAILABLE' }))
        .then((reply) => {
          if (reply && reply.userMessage) ns.showInPageNotice(reply.userMessage);
        })
        .catch(() => {});
    } catch (_error) {
      // extension reloaded under the page: nothing left to ask
    }
  }

  function fail(request, runtime, error) {
    if (!end(request)) return;
    closePort(request);
    if (typeof ns.removeTranslateIcon === 'function') ns.removeTranslateIcon();
    notify(runtime, error);
  }

  ns.requestSelectionTranslation = function requestSelectionTranslation(text, position, {
    runtime = globalThis.chrome && globalThis.chrome.runtime,
    timeoutMs = REPLY_TIMEOUT_MS,
  } = {}) {
    if (current) {
      const previous = current;
      end(previous);
      closePort(previous);
    }
    const request = { port: null, timer: null };
    current = request;
    ns.state.translationInProgress = true;
    request.timer = setTimeout(() => fail(request, runtime, { code: 'TRANSLATION_UNAVAILABLE' }), timeoutMs);

    try {
      request.port = runtime.connect({ name: PORT_NAME });
      request.port.onMessage.addListener((message) => {
        if (!message || message.requestId !== 1 || current !== request) return;
        const response = message.response || {};
        if (!response.ok) {
          fail(request, runtime, response.error);
          return;
        }
        end(request);
        closePort(request);
        ns.showTranslationResult({ translation: response.translation, position });
      });
      // The worker went away (restart, extension update) before answering.
      request.port.onDisconnect.addListener(() => fail(request, runtime, { code: 'TRANSLATION_UNAVAILABLE' }));
      request.port.postMessage({ action: 'translateText', requestId: 1, text });
    } catch (_error) {
      fail(request, runtime, { code: 'TRANSLATION_UNAVAILABLE' });
    }
  };
})(globalThis.AITranslator);
