import { registerContextMenu, handleContextMenuClick } from './background/context-menu.js';
import { registerMessageRouter } from './background/message-router.js';
import { registerPageTranslationHandlers } from './background/page-translation-orchestrator.js';
import { getOrIssueInstallToken } from './background/install-token-store.js';

// Service worker entry point (ES module). Listeners are registered at the top
// level so Chrome can wake the worker for them.

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    // First install only: do not overwrite user settings on updates.
    chrome.storage.sync.set({
      uiTheme: 'light',
      uiLang: 'en',
      targetLangCode: 'vi',
      targetLangName: 'Vietnamese',
    });
  }
  registerContextMenu();
  getOrIssueInstallToken().catch((error) => {
    console.warn('Install token will be requested on first translation:', error.message);
  });
});

chrome.contextMenus.onClicked.addListener(handleContextMenuClick);

registerMessageRouter();
registerPageTranslationHandlers();
