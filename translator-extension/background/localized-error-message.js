import { translationErrorMessage } from '../shared/translation-error-messages.js';
import { loadCatalog, createTranslator } from '../shared/i18n.js';

// Content scripts are classic scripts and cannot import the message catalog,
// so the service worker localizes error text before sending it down.
export async function localizedErrorMessage(error) {
  let uiLang;
  try {
    uiLang = (await chrome.storage.sync.get('uiLang')).uiLang;
  } catch (_error) {
    uiLang = undefined; // storage unavailable: the default language is used
  }
  let t;
  try {
    t = createTranslator((await loadCatalog(uiLang)).messages);
  } catch (_error) {
    t = createTranslator({}); // catalog unreadable: the key itself is still better than nothing
  }
  return translationErrorMessage(error || { code: 'UNKNOWN' }, t);
}
