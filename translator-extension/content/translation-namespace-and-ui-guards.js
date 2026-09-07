// Shared namespace for every AI Translator content-script module.
// Content scripts are classic scripts that share one isolated world, so this
// object is the only cross-file contract. Load order is fixed in manifest.json:
// this file must come first.
globalThis.AITranslator = globalThis.AITranslator || {};

(function (ns) {
  ns.UI_IDS = {
    RESULT_POPUP: 'ai-translation',
    SELECT_ICON: 'translate-icon',
    HOVER_TOOLTIP: 'hover-translate-tooltip',
    NOTICE_TOAST: 'ait-notice-toast',
  };

  ns.state = {
    currentTheme: 'light',
    currentUILang: 'vi',
    translationInProgress: false, // true while a selection translation request is running
  };

  // True when an element (or the parent of a text node) is part of our own UI
  // (result popup, select icon, hover tooltip), so hover/select ignore it.
  ns.isWithinTranslationUI = function isWithinTranslationUI(element) {
    const el = element instanceof Element ? element : element?.parentElement;
    if (!el) return false;
    return Boolean(
      el.closest(`#${ns.UI_IDS.RESULT_POPUP}`) ||
      el.closest(`#${ns.UI_IDS.SELECT_ICON}`) ||
      el.closest(`#${ns.UI_IDS.HOVER_TOOLTIP}`) ||
      el.closest(`#${ns.UI_IDS.NOTICE_TOAST}`)
    );
  };
})(globalThis.AITranslator);
