import { translationErrorMessage } from '../shared/translation-error-messages.js';

// Content scripts are classic scripts and cannot import the shared message
// table, so the service worker localizes error text before sending it down.
export async function localizedErrorMessage(error) {
  let uiLang = 'vi';
  try {
    const data = await chrome.storage.sync.get('uiLang');
    if (data.uiLang) uiLang = data.uiLang;
  } catch (_error) {
    // storage unavailable: keep the default language
  }
  return translationErrorMessage(error || { code: 'UNKNOWN' }, uiLang);
}
