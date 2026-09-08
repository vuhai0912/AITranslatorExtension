// Mirrors the theme setting into the shared state (the in-page result popup
// and tooltip follow it) and keeps it fresh when the user changes it.
(function (ns) {
  chrome.storage.sync.get(['uiTheme'], (data) => {
    ns.state.currentTheme = data.uiTheme || 'light';
  });

  chrome.storage.onChanged.addListener((changes) => {
    if (changes.uiTheme) ns.state.currentTheme = changes.uiTheme.newValue;
  });
})(globalThis.AITranslator);
