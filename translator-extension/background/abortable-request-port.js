// Requests that should die with the page that asked for them run over a port
// that page opens: page translation batches
// (content/page-translation/background-request-channel.js) and single-text
// translation (shared/text-translation-request.js,
// content/selection-translation-request.js). The port disconnects on its own
// when the page is reloaded, closed or navigates away, and pages close it when
// they stop caring; every fetch still running for it is aborted then, which
// drops the connection so the server stops calling the model for a reader who
// is gone.

// handlers: { [action]: (message, signal) => Promise<response> }
export function registerAbortableRequestPort({ runtime, name, handlers }) {
  runtime.onConnect.addListener((port) => {
    if (port.name !== name) return;
    const running = new Set(); // AbortController per request in flight
    let open = true;

    port.onDisconnect.addListener(() => {
      open = false;
      for (const controller of running) controller.abort();
      running.clear();
    });

    port.onMessage.addListener(async (message) => {
      const handler = message && Object.prototype.hasOwnProperty.call(handlers, message.action) ? handlers[message.action] : null;
      if (!handler || message.requestId === undefined) return;
      const controller = new AbortController();
      running.add(controller);
      let response;
      try {
        response = await handler(message, controller.signal);
      } catch (error) {
        response = { ok: false, error: { code: 'UNKNOWN', message: error && error.message } };
      } finally {
        running.delete(controller);
      }
      if (!open) return;
      try {
        port.postMessage({ requestId: message.requestId, response });
      } catch (_error) {
        // the page went away between the reply and the post
      }
    });
  });
}
