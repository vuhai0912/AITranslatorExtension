// Single-text translation over a port opened for the one request. When the
// page that asked closes (the side panel, say), the port closes with it and the
// service worker aborts the request, so the server stops spending on it
// (background/abortable-request-port.js). Content scripts cannot import this
// module; content/selection-translation-request.js speaks the same contract.
export const TEXT_TRANSLATION_PORT_NAME = 'textTranslation:requests';

const failure = (code) => ({ ok: false, error: { code } });

// Resolves with { ok: true, translation, source } or { ok: false, error }.
// Never rejects. `runtime` is chrome.runtime, injectable for tests.
export function requestTextTranslation({ text, targetLang, sourceLang }, { runtime = globalThis.chrome && globalThis.chrome.runtime } = {}) {
  return new Promise((resolve) => {
    let settled = false;
    let port = null;
    const settle = (response) => {
      if (settled) return;
      settled = true;
      resolve(response);
      if (!port) return;
      try {
        port.disconnect();
      } catch (_error) {
        // already closed
      }
    };
    try {
      port = runtime.connect({ name: TEXT_TRANSLATION_PORT_NAME });
      port.onMessage.addListener((message) => {
        if (message && message.requestId === 1) settle(message.response || failure('BAD_RESPONSE'));
      });
      // The worker went away (restart, extension update) before answering.
      port.onDisconnect.addListener(() => settle(failure('NETWORK_ERROR')));
      port.postMessage({ action: 'translateText', requestId: 1, text, targetLang, sourceLang });
    } catch (_error) {
      settle(failure('NETWORK_ERROR'));
    }
  });
}
