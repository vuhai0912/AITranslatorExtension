import { postAuthenticatedJson } from './translation-api-client.js';
import { localizedErrorMessage } from './localized-error-message.js';
import { reachPageTranslation } from './content-script-injector.js';

// Bridges full-page translation between the popup, the content scripts
// (one per frame) and the server. Keeps a small per-tab state for the popup
// and the toolbar badge; the heavy lifting happens in the content script.
const tabStates = new Map(); // tabId -> { status, targetLang, mode, done, total, busy }
const BADGE_COLOR = '#4f46e5';

function badgeTextFor(state) {
  if (!state || state.status !== 'translated' || !state.targetLang) return '';
  return state.targetLang.split('-')[0].toUpperCase().slice(0, 3);
}

async function setBadge(tabId, state) {
  try {
    await chrome.action.setBadgeBackgroundColor({ tabId, color: BADGE_COLOR });
    await chrome.action.setBadgeText({ tabId, text: badgeTextFor(state) });
  } catch (_error) {
    // Tab may be gone
  }
}

async function errorPayload(error) {
  return {
    code: error.code || 'UNKNOWN',
    status: error.status || 0,
    message: error.message,
    retryAfterSeconds: error.retryAfterSeconds,
    userMessage: await localizedErrorMessage(error),
  };
}

async function handleGetProfile({ pageContext, targetLang }) {
  try {
    const data = await postAuthenticatedJson('/api/page-profile', { ...pageContext, targetLang });
    return { ok: true, profile: data.profile, cached: Boolean(data.cached) };
  } catch (error) {
    return { ok: false, error: await errorPayload(error) };
  }
}

async function handleTranslateBatch({ action, ...body }) {
  try {
    const data = await postAuthenticatedJson('/api/translate/batch', body);
    return { ok: true, segments: data.segments, meta: data.meta };
  } catch (error) {
    return { ok: false, error: await errorPayload(error) };
  }
}

function handleProgress(message, sender) {
  const tabId = sender && sender.tab && sender.tab.id;
  if (tabId === undefined) return;
  const state = {
    status: message.status,
    targetLang: message.targetLang,
    mode: message.mode,
    done: message.done,
    total: message.total,
    busy: Boolean(message.busy),
    pausedUntil: Number(message.pausedUntil) || 0,
    error: message.error || null,
  };
  if (state.status === 'idle') tabStates.delete(tabId);
  else tabStates.set(tabId, state);
  setBadge(tabId, state);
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
  const state = tabStates.get(tabId) || null;
  try {
    const detection = await reachPageTranslation({ api: chrome, tabId, url });
    return { ok: true, state, detection };
  } catch (error) {
    return { ok: false, state, error: { code: error.code || 'NO_CONTENT_SCRIPT', message: error.message } };
  }
}

export function registerPageTranslationHandlers() {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || typeof message.action !== 'string') return false;
    switch (message.action) {
      case 'pageTranslation:getProfile':
        handleGetProfile(message).then(sendResponse);
        return true;
      case 'pageTranslation:translateBatch':
        handleTranslateBatch(message).then(sendResponse);
        return true;
      case 'pageTranslation:progress':
        handleProgress(message, sender);
        return false;
      case 'pageTranslation:command':
        handleCommand(message).then(sendResponse);
        return true;
      case 'pageTranslation:queryTab':
        handleQueryTab(message).then(sendResponse);
        return true;
      case 'pageTranslation:tabState':
        sendResponse({ ok: true, state: tabStates.get(message.tabId) || null });
        return false;
      default:
        return false;
    }
  });

  chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo.status === 'loading') {
      tabStates.delete(tabId);
      setBadge(tabId, null);
    }
  });
  chrome.tabs.onRemoved.addListener((tabId) => tabStates.delete(tabId));
}
