// Requests from the page to the background (batch translation, page profile)
// travel over one long-lived port per page. The port closes by itself when the
// page goes away (reload, tab closed, navigation to another document) and is
// closed on purpose when translation stops; the background then aborts every
// server request still running for it, so nobody keeps paying for text no
// reader will see (see background/abortable-request-port.js).
// A closed channel stays closed: work of a stopped translation that was still
// on its way (waiting on language detection, say) cannot reopen it.
(function (ns) {
  const pt = ns.pageTranslation = ns.pageTranslation || {};
  pt.PAGE_TRANSLATION_PORT_NAME = 'pageTranslation:requests';

  const failure = (code) => ({ ok: false, error: { code } });

  pt.createBackgroundRequestChannel = function createBackgroundRequestChannel({
    runtime = globalThis.chrome && globalThis.chrome.runtime,
  } = {}) {
    let port = null;
    let closed = false;
    let nextRequestId = 1;
    const waiting = new Map(); // requestId -> resolve

    function settleAll(response) {
      const resolvers = [...waiting.values()];
      waiting.clear();
      for (const resolve of resolvers) resolve(response);
    }

    function connect() {
      const opened = runtime.connect({ name: pt.PAGE_TRANSLATION_PORT_NAME });
      opened.onMessage.addListener((message) => {
        const resolve = message && waiting.get(message.requestId);
        if (!resolve) return;
        waiting.delete(message.requestId);
        resolve(message.response);
      });
      opened.onDisconnect.addListener(() => {
        if (port !== opened) return;
        port = null;
        // The background went away (worker restart, extension update): those
        // requests are lost, which callers handle like a network error.
        settleAll(failure('NETWORK_ERROR'));
      });
      return opened;
    }

    // Resolves with the background's reply, or with { ok: false, error } when
    // the channel is or gets closed first. Never rejects.
    function request(message) {
      return new Promise((resolve) => {
        if (closed) {
          resolve(failure('CANCELLED'));
          return;
        }
        const requestId = nextRequestId;
        nextRequestId += 1;
        try {
          if (!port) port = connect();
          waiting.set(requestId, resolve);
          port.postMessage({ ...message, requestId });
        } catch (_error) {
          // Extension reloaded under the page, or the port died before its
          // disconnect event arrived.
          waiting.delete(requestId);
          port = null;
          resolve(failure('NETWORK_ERROR'));
        }
      });
    }

    // Cancels everything in flight, for good: the background aborts it upstream.
    function close() {
      closed = true;
      const closing = port;
      port = null;
      settleAll(failure('CANCELLED'));
      if (!closing) return;
      try {
        closing.disconnect();
      } catch (_error) {
        // already disconnected
      }
    }

    return { request, close };
  };
})(globalThis.AITranslator);
