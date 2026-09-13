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

// Runs inside the page, in the content scripts' world: reads the current
// selection and its position, then starts the same request the select icon
// does. A tab whose content scripts are not loaded (open since before the
// install) has nowhere to show a result, so nothing is sent and nothing is paid.
function sendSelectionForTranslation() {
  const ns = globalThis.AITranslator;
  if (!ns || typeof ns.requestSelectionTranslation !== 'function') return;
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
  ns.requestSelectionTranslation(text, position);
}
