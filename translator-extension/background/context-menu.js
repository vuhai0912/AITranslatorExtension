const CONTEXT_MENU_ID = 'translate';

export function registerContextMenu() {
  chrome.contextMenus.create({
    id: CONTEXT_MENU_ID,
    title: chrome.i18n.getMessage('contextMenuTranslate'),
    contexts: ['selection'],
  });
}

export function handleContextMenuClick(info, tab) {
  if (info.menuItemId !== CONTEXT_MENU_ID || !tab || tab.id === undefined) return;
  chrome.scripting.executeScript({
    target: { tabId: tab.id, frameIds: info.frameId !== undefined ? [info.frameId] : undefined },
    func: sendSelectionForTranslation,
  });
}

// Runs inside the page: reads the current selection and its position, then
// asks the service worker to translate it (same message the select icon sends).
function sendSelectionForTranslation() {
  const selection = window.getSelection();
  const text = selection ? selection.toString().trim() : '';
  if (!text) return;

  let position;
  if (selection.rangeCount > 0) {
    const rect = selection.getRangeAt(0).getBoundingClientRect();
    position = {
      left: window.scrollX + rect.left,
      top: window.scrollY + rect.top,
      bottom: window.scrollY + rect.bottom,
      right: window.scrollX + rect.right,
      width: rect.width,
      height: rect.height,
    };
  }
  chrome.runtime.sendMessage({ action: 'translate', text, position });
}
