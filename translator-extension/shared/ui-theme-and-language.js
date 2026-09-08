import { loadCatalog, createTranslator, applyTranslations } from './i18n.js';
import { isRtlUiLanguage } from './ui-languages.js';

// Applies the user's theme (light/dark) and interface language to an
// extension page. Elements carrying data-i18n="key" get their text from the
// message catalog; right-to-left languages flip the page direction.
export function applyTheme(theme, body = document.body) {
  body.setAttribute('data-theme', theme === 'dark' ? 'dark' : 'light');
}

// Loads the catalog for `code`, fills the page and returns t(key, params)
// with `t.code` set to the resolved language.
export async function applyInterfaceLanguage(code, root = document) {
  const { code: resolved, messages } = await loadCatalog(code);
  const t = createTranslator(messages);
  t.code = resolved;
  root.documentElement.lang = resolved;
  root.documentElement.dir = isRtlUiLanguage(resolved) ? 'rtl' : 'ltr';
  if (root.body) root.body.setAttribute('data-lang', resolved);
  applyTranslations(root, t);
  return t;
}

// Reads theme + interface language once and follows later changes made in
// the options page. onChange receives { theme, uiLang, t }.
export function bindThemeAndLanguage(onChange) {
  chrome.storage.sync.get(['uiTheme', 'uiLang'], async (data) => {
    const theme = data.uiTheme || 'light';
    applyTheme(theme);
    const t = await applyInterfaceLanguage(data.uiLang);
    if (onChange) onChange({ theme, uiLang: t.code, t });
  });
  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area !== 'sync') return;
    if (changes.uiTheme) applyTheme(changes.uiTheme.newValue);
    if (changes.uiLang) {
      const t = await applyInterfaceLanguage(changes.uiLang.newValue);
      if (onChange) onChange({ theme: changes.uiTheme ? changes.uiTheme.newValue : undefined, uiLang: t.code, t });
    }
  });
}
