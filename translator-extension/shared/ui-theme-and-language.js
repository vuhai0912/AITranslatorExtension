import { loadCatalog, createTranslator, applyTranslations } from './i18n.js';
import { isRtlUiLanguage } from './ui-languages.js';
import { createChromeSettingsStore } from './settings-store.js';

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

// Applies theme + interface language once (resolves with { theme, uiLang, t })
// and keeps following changes made in the options page; every later change
// is delivered to onChange with the same shape. Values come normalized from
// the settings store.
export async function bindThemeAndLanguage(onChange) {
  const store = createChromeSettingsStore();
  let sequence = 0;
  const apply = async (settings) => {
    const current = (sequence += 1);
    applyTheme(settings.uiTheme);
    const t = await applyInterfaceLanguage(settings.uiLang);
    if (current !== sequence) return null; // a newer change already won
    return { theme: settings.uiTheme, uiLang: t.code, t };
  };
  store.onChange(async (patch) => {
    if (!patch.uiTheme && !patch.uiLang) return;
    const result = await apply(await store.load());
    if (result && onChange) onChange(result);
  });
  const initial = await apply(await store.load());
  if (initial && onChange) onChange(initial);
  return initial;
}
