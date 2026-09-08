import { registerContextMenu, handleContextMenuClick } from './background/context-menu.js';
import { registerMessageRouter } from './background/message-router.js';
import { registerPageTranslationHandlers } from './background/page-translation-orchestrator.js';
import { getOrIssueInstallToken } from './background/install-token-store.js';
import { SETTINGS_DEFAULTS } from './shared/settings-store.js';

// Service worker entry point (ES module). Listeners are registered at the top
// level so Chrome can wake the worker for them.

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    // First install only: do not overwrite user settings on updates.
    chrome.storage.sync.set({
      uiTheme: SETTINGS_DEFAULTS.uiTheme,
      uiLang: SETTINGS_DEFAULTS.uiLang,
      targetLangCode: SETTINGS_DEFAULTS.targetLangCode,
    });
  }
  if (details.reason === 'update') {
    // Keys older versions wrote and nothing reads any more.
    chrome.storage.sync.remove(['pageTargetLangCode', 'targetLangName']);
  }
  registerContextMenu();
  getOrIssueInstallToken().catch((error) => {
    console.warn('Install token will be requested on first translation:', error.message);
  });
});

chrome.contextMenus.onClicked.addListener(handleContextMenuClick);

registerMessageRouter();
registerPageTranslationHandlers();
