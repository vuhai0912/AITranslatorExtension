import { translateText } from './translation-api-client.js';
import { localizedErrorMessage } from './localized-error-message.js';
import { registerAbortableRequestPort } from './abortable-request-port.js';
import { SETTINGS_DEFAULTS } from '../shared/settings-store.js';
import { TEXT_TRANSLATION_PORT_NAME } from '../shared/text-translation-request.js';

// Single-text translation for the side panel, the selection icon and the
// context menu. Each request comes over a port opened for it
// (shared/text-translation-request.js, content/selection-translation-request.js),
// so when the page that asked goes away the fetch is aborted and the server
// stops working on it.
//   port 'textTranslation:requests': { action: 'translateText', requestId, text, targetLang?, sourceLang? }
//     -> { ok: true, translation, source } | { ok: false, error: { code, ..., userMessage } }
//   message { action: 'localizeErrorMessage', code } -> { userMessage }
//     for content scripts, which cannot load the catalog, when no reply came at all
export function registerMessageRouter() {
  registerAbortableRequestPort({
    runtime: chrome.runtime,
    name: TEXT_TRANSLATION_PORT_NAME,
    handlers: { translateText: handleTranslateText },
  });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || message.action !== 'localizeErrorMessage') return false;
    localizedErrorMessage({ code: String(message.code || 'UNKNOWN') }).then((userMessage) => sendResponse({ userMessage }));
    return true; // keep the channel open for the async response
  });
}

async function readTargetLang() {
  const data = await chrome.storage.sync.get(['targetLangCode']);
  return data.targetLangCode || SETTINGS_DEFAULTS.targetLangCode;
}

// The selection icon and the context menu leave targetLang out: they translate
// into the language chosen in the settings.
async function handleTranslateText({ text, targetLang, sourceLang }, signal) {
  try {
    const target = targetLang || (await readTargetLang());
    const result = await translateText({ text, targetLang: target, sourceLang }, { signal });
    return { ok: true, translation: result.translation, source: result.source };
  } catch (error) {
    return {
      ok: false,
      error: {
        code: error.code || 'UNKNOWN',
        status: error.status || 0,
        message: error.message,
        retryAfterSeconds: error.retryAfterSeconds,
        userMessage: await localizedErrorMessage(error),
      },
    };
  }
}
