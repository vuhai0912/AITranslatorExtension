import { postAuthenticatedJson } from './translation-api-client.js';
import { localizedErrorMessage } from './localized-error-message.js';
import { reachPageTranslation } from './content-script-injector.js';
import { registerAbortableRequestPort } from './abortable-request-port.js';
import { createPageTranslationTabState } from './page-translation-tab-state.js';

// Bridges full-page translation between the popup, the content scripts
// (one per frame) and the server. Server requests arrive over one port per
// page and are aborted when that page goes away or stops; progress reports
// feed the per-tab note the popup and the toolbar badge read.
const tabState = createPageTranslationTabState({ api: chrome });
// Opened by content/page-translation/background-request-channel.js.
const PAGE_TRANSLATION_PORT_NAME = 'pageTranslation:requests';

async function errorPayload(error) {
  return {
    code: error.code || 'UNKNOWN',
    status: error.status || 0,
    message: error.message,
    retryAfterSeconds: error.retryAfterSeconds,
    userMessage: await localizedErrorMessage(error),
  };
}

async function handleGetProfile({ pageContext, targetLang }, signal) {
  try {
    const data = await postAuthenticatedJson('/api/page-profile', { ...pageContext, targetLang }, { signal });
    return { ok: true, profile: data.profile, cached: Boolean(data.cached) };
  } catch (error) {
    return { ok: false, error: await errorPayload(error) };
  }
}

async function handleTranslateBatch({ action, requestId, ...body }, signal) {
  try {
    const data = await postAuthenticatedJson('/api/translate/batch', body, { signal });
    return { ok: true, segments: data.segments, meta: data.meta };
  } catch (error) {
    return { ok: false, error: await errorPayload(error) };
  }
}

function senderTabId(sender) {
  return sender && sender.tab ? sender.tab.id : undefined;
}

function handleProgress(message, sender) {
  const tabId = senderTabId(sender);
  if (tabId === undefined) return;
  tabState.recordFrame(tabId, Number(sender.frameId) || 0, message);
}

// The top frame saw the app change screen and stopped: every other frame of
// the tab stops too, so an iframe does not keep translating a view the reader
// has left.
function handleNavigated(sender) {
  const tabId = senderTabId(sender);
  if (tabId === undefined) return;
  chrome.tabs.sendMessage(tabId, { action: 'pageTranslation:restore' }).catch(() => {});
}

async function handleCommand({ command, tabId, targetLang, mode, sourceLang, includeChrome }) {
  const action = command === 'restore' ? 'pageTranslation:restore' : 'pageTranslation:start';
  try {
    const response = await chrome.tabs.sendMessage(tabId, { action, targetLang, mode, sourceLang, includeChrome: Boolean(includeChrome) });
    return { ok: true, response };
  } catch (error) {
    return { ok: false, error: { code: 'NO_CONTENT_SCRIPT', message: error.message } };
  }
}

async function handleQueryTab({ tabId, url }) {
  try {
    const detection = await reachPageTranslation({ api: chrome, tabId, url });
    let state = tabState.stateOf(tabId);
    // The page is the authority: whenever it and the note disagree (worker
    // restarted, or the tab loaded another document and has not finished), ask it.
    const pageTranslating = Boolean(detection && detection.status === 'translated');
    if (Boolean(state) !== pageTranslating) state = await tabState.syncWithPage(tabId);
    return { ok: true, state, detection };
  } catch (error) {
    return { ok: false, state: tabState.stateOf(tabId), error: { code: error.code || 'NO_CONTENT_SCRIPT', message: error.message } };
  }
}

async function handleTabState(tabId) {
  return tabState.stateOf(tabId) || tabState.syncWithPage(tabId);
}

export function registerPageTranslationHandlers() {
  registerAbortableRequestPort({
    runtime: chrome.runtime,
    name: PAGE_TRANSLATION_PORT_NAME,
    handlers: {
      'pageTranslation:getProfile': handleGetProfile,
      'pageTranslation:translateBatch': handleTranslateBatch,
    },
  });

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || typeof message.action !== 'string') return false;
    switch (message.action) {
      case 'pageTranslation:progress':
        handleProgress(message, sender);
        return false;
      case 'pageTranslation:navigated':
        handleNavigated(sender);
        return false;
      case 'pageTranslation:command':
        handleCommand(message).then(sendResponse);
        return true;
      case 'pageTranslation:queryTab':
        handleQueryTab(message).then(sendResponse);
        return true;
      case 'pageTranslation:tabState':
        handleTabState(message.tabId).then((state) => sendResponse({ ok: true, state }));
        return true;
      default:
        return false;
    }
  });

  // Chrome also reports "loading" for same-document navigations (a hash router
  // changing screen), so the note is not dropped then. Once the tab has
  // finished loading, the page says whether it is still translating: a new
  // document is not, an app that only changed its URL may be.
  chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo.status === 'complete' && tabState.hasTab(tabId)) tabState.syncWithPage(tabId);
  });
  chrome.tabs.onRemoved.addListener((tabId) => tabState.forgetTab(tabId));
}
