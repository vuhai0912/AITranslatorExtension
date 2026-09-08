import { translateText } from './translation-api-client.js';
import { localizedErrorMessage } from './localized-error-message.js';
import { SETTINGS_DEFAULTS } from '../shared/settings-store.js';

// Routes runtime messages from content scripts, popup, and side panel.
//   { action: 'translate', text, position }      -> result pushed back to the tab (showTranslation / translationFailed)
//   { action: 'translateText', text, targetLang, sourceLang } -> answered via sendResponse
export function registerMessageRouter() {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || typeof message.action !== 'string') return false;

    switch (message.action) {
      case 'translate':
        handleTranslateSelection(message, sender);
        return false;
      case 'translateText':
        handleTranslateText(message).then(sendResponse);
        return true; // keep the channel open for the async response
      default:
        return false;
    }
  });
}

async function readTargetLang() {
  const data = await chrome.storage.sync.get(['targetLangCode']);
  return data.targetLangCode || SETTINGS_DEFAULTS.targetLangCode;
}

function sendToSenderFrame(sender, payload) {
  const tabId = sender && sender.tab && sender.tab.id;
  if (tabId === undefined) return;
  const options = sender.frameId !== undefined ? { frameId: sender.frameId } : undefined;
  chrome.tabs.sendMessage(tabId, payload, options).catch(() => {
    // Tab or frame is gone; nothing to show.
  });
}

async function handleTranslateSelection(message, sender) {
  try {
    const targetLang = await readTargetLang();
    const { translation } = await translateText({ text: message.text, targetLang });
    sendToSenderFrame(sender, { action: 'showTranslation', translation, position: message.position });
  } catch (error) {
    console.error('Translation error:', error);
    sendToSenderFrame(sender, {
      action: 'translationFailed',
      code: error.code || 'UNKNOWN',
      retryAfterSeconds: error.retryAfterSeconds,
      userMessage: await localizedErrorMessage(error),
    });
  }
}

async function handleTranslateText({ text, targetLang, sourceLang }) {
  try {
    const result = await translateText({ text, targetLang, sourceLang });
    return { ok: true, translation: result.translation, source: result.source };
  } catch (error) {
    return {
      ok: false,
      error: {
        code: error.code || 'UNKNOWN',
        status: error.status || 0,
        message: error.message,
        retryAfterSeconds: error.retryAfterSeconds,
      },
    };
  }
}
