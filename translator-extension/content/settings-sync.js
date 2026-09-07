// Mirrors the popup settings (theme, UI language) into the shared state and
// keeps them fresh when the user changes them.
(function (ns) {
  chrome.storage.sync.get(['uiTheme', 'uiLang'], (data) => {
    ns.state.currentTheme = data.uiTheme || 'light';
    ns.state.currentUILang = data.uiLang || 'vi';
  });

  chrome.storage.onChanged.addListener((changes) => {
    if (changes.uiTheme) ns.state.currentTheme = changes.uiTheme.newValue;
    if (changes.uiLang) ns.state.currentUILang = changes.uiLang.newValue;
  });
})(globalThis.AITranslator);
