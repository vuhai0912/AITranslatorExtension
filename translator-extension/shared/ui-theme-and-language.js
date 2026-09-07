// Applies the user's theme (light/dark) and UI language (vi/en) to an
// extension page. Elements carrying data-vi / data-en get their text swapped.
export function applyTheme(theme, body = document.body) {
  body.setAttribute('data-theme', theme === 'dark' ? 'dark' : 'light');
}

export function applyUiLanguage(lang, root = document) {
  const uiLang = lang === 'en' ? 'en' : 'vi';
  root.body?.setAttribute?.('data-lang', uiLang);
  for (const element of root.querySelectorAll('[data-vi][data-en]')) {
    const text = element.getAttribute(uiLang === 'en' ? 'data-en' : 'data-vi');
    if (element.hasAttribute('data-i18n-attr')) {
      element.setAttribute(element.getAttribute('data-i18n-attr'), text);
    } else {
      element.textContent = text;
    }
  }
  return uiLang;
}

// Reads theme + UI language once and keeps them in sync with the popup settings.
export function bindThemeAndLanguage(onChange) {
  chrome.storage.sync.get(['uiTheme', 'uiLang'], (data) => {
    applyTheme(data.uiTheme || 'light');
    const uiLang = applyUiLanguage(data.uiLang || 'vi');
    if (onChange) onChange({ theme: data.uiTheme || 'light', uiLang });
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    if (changes.uiTheme) applyTheme(changes.uiTheme.newValue);
    if (changes.uiLang) {
      const uiLang = applyUiLanguage(changes.uiLang.newValue);
      if (onChange) onChange({ theme: changes.uiTheme?.newValue, uiLang });
    }
  });
}
