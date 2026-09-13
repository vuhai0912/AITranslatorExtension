import { createLanguageDropdown } from './shared/language-dropdown.js';
import { localizedLanguageOptions, localizedLanguageName } from './shared/supported-languages.js';
import { AUTO_SOURCE, buildSourceLanguageOptions, effectiveSourceLanguage } from './shared/source-language-options.js';
import { withFlags } from './shared/language-flags.js';
import { translationErrorMessage } from './shared/translation-error-messages.js';

// "Translate this page" card in the popup: a from -> to row (source picker
// defaulting to automatic detection, shared target language picker), display
// mode, one button that toggles between translating and showing the original,
// and status/error lines fed by the background's per-tab state. Texts come
// from getT().
const POLL_MS = 700;

export function bindPageTranslationControls({ tab, store, settings, getT }) {
  const el = {
    modeInputs: [...document.querySelectorAll('input[name="pageTranslateMode"]')],
    chrome: document.getElementById('translateChrome'), // also translate menus, header and footer
    button: document.getElementById('translatePageBtn'),
    label: document.getElementById('translatePageLabel'),
    status: document.getElementById('pageTranslateStatus'),
    error: document.getElementById('pageTranslateError'),
  };
  const t = (key, params) => getT()(key, params);
  const uiLang = () => getT().code;
  const pickerStrings = () => ({ search: t('picker.search'), noResults: t('picker.noResults') });
  let detection = null;
  let tabState = null;
  let pollTimer = null;

  let labelsFor = uiLang(); // interface language the target labels were built for
  let sourceOptionsFor = ''; // interface language + detection the source entries were built for
  const sourceLanguage = createLanguageDropdown(document.getElementById('sourceLanguage'), {
    languages: buildSourceLanguageOptions({ uiLang: uiLang(), detectedCode: null, t, flags: true }),
    value: AUTO_SOURCE,
    strings: pickerStrings(),
    labelledBy: 'fromCaption',
    icons: true,
    onChange: () => render(),
  });
  const targetLanguage = createLanguageDropdown(document.getElementById('targetLanguage'), {
    languages: withFlags(localizedLanguageOptions(uiLang())),
    value: settings.targetLangCode,
    strings: pickerStrings(),
    labelledBy: 'toCaption',
    icons: true,
    onChange: (code) => {
      store.save({ targetLangCode: code });
      render();
    },
  });

  const selectedMode = () => (el.modeInputs.find((input) => input.checked) || {}).value || 'bilingual';
  const sourceCode = () => effectiveSourceLanguage(sourceLanguage.value, detection && detection.lang);
  const sameLanguage = () => Boolean(sourceCode()) && sourceCode() === targetLanguage.value;

  function showError(error) {
    if (!error) {
      el.error.classList.add('hidden');
      el.error.textContent = '';
      return;
    }
    el.error.textContent = translationErrorMessage(error, getT());
    el.error.classList.remove('hidden');
  }

  function renderLanguages() {
    const detectedCode = (detection && detection.lang) || null;
    const sourceKey = `${uiLang()}|${detectedCode || ''}`;
    if (sourceOptionsFor !== sourceKey) {
      sourceOptionsFor = sourceKey;
      sourceLanguage.setLanguages(buildSourceLanguageOptions({ uiLang: uiLang(), detectedCode, t, flags: true }));
      sourceLanguage.setStrings(pickerStrings());
    }
    if (labelsFor !== uiLang()) {
      labelsFor = uiLang();
      targetLanguage.setLanguages(withFlags(localizedLanguageOptions(labelsFor)));
      targetLanguage.setStrings(pickerStrings());
    }
  }

  function renderIdle() {
    el.label.textContent = t('popup.translate');
    showError(null);
    if (!detection || !detection.hasText) {
      el.button.disabled = true;
      el.status.textContent = t('popup.noText');
      return;
    }
    if (sameLanguage()) {
      el.button.disabled = true;
      el.status.textContent = t('popup.sameLanguage', { language: localizedLanguageName(sourceCode(), uiLang()) });
      return;
    }
    el.button.disabled = false;
    el.status.textContent = '';
  }

  function renderTranslated() {
    el.button.disabled = false;
    el.label.textContent = t('popup.showOriginal');
    const { done = 0, total = 0, busy, pausedUntil = 0, error } = tabState || {};
    const pauseSeconds = Math.ceil((pausedUntil - Date.now()) / 1000);
    const progress = t('popup.progress', { done, total });
    if (pauseSeconds > 0) {
      el.status.textContent = `${t('popup.paused', { seconds: pauseSeconds })}. ${progress}`;
    } else {
      el.status.textContent = busy || done < total ? `${t('popup.translating')} ${progress}` : progress;
    }
    showError(error);
  }

  function render() {
    renderLanguages();
    if (tabState && tabState.status === 'translated') renderTranslated();
    else renderIdle();
  }

  function isSettled(state) {
    return !state || (state.status === 'translated' && !state.busy && state.done >= state.total && !(state.pausedUntil > Date.now()));
  }

  function stopPolling() {
    clearInterval(pollTimer);
    pollTimer = null;
  }

  function startPolling() {
    stopPolling();
    pollTimer = setInterval(async () => {
      const response = await chrome.runtime.sendMessage({ action: 'pageTranslation:tabState', tabId: tab.id });
      tabState = response && response.state;
      render();
      if (isSettled(tabState)) stopPolling();
    }, POLL_MS);
  }

  async function sendCommand(command) {
    el.button.disabled = true;
    const response = await chrome.runtime.sendMessage({
      action: 'pageTranslation:command',
      command,
      tabId: tab.id,
      targetLang: targetLanguage.value,
      mode: selectedMode(),
      sourceLang: sourceCode() || undefined,
      includeChrome: el.chrome.checked,
    });
    if (!response || !response.ok) {
      el.status.textContent = t('popup.commandFailed');
      el.button.disabled = false;
      return;
    }
    tabState = command === 'start'
      ? { status: 'translated', targetLang: targetLanguage.value, mode: selectedMode(), done: 0, total: 0, busy: true }
      : null;
    render();
    if (command === 'start') startPolling();
  }

  async function init() {
    for (const input of el.modeInputs) input.checked = input.value === settings.pageTranslateMode;
    for (const input of el.modeInputs) {
      input.addEventListener('change', () => store.save({ pageTranslateMode: selectedMode() }));
    }
    el.chrome.checked = Boolean(settings.pageTranslateChrome);
    el.chrome.addEventListener('change', () => store.save({ pageTranslateChrome: el.chrome.checked }));
    el.button.addEventListener('click', () => sendCommand(tabState && tabState.status === 'translated' ? 'restore' : 'start'));
    window.addEventListener('unload', stopPolling);
    renderLanguages();

    if (!tab || !/^(https?|file):/.test(tab.url || '')) {
      el.button.disabled = true;
      el.status.textContent = t('popup.unsupported');
      return;
    }
    const response = await chrome.runtime.sendMessage({ action: 'pageTranslation:queryTab', tabId: tab.id, url: tab.url });
    detection = response && response.detection;
    tabState = (response && response.state) || null;
    // The page itself is the authority on whether it is translating: the
    // background's note is in-memory and goes away when its worker restarts.
    if (!tabState && detection && detection.status === 'translated') {
      tabState = { status: 'translated', targetLang: detection.targetLang, mode: detection.mode, done: 0, total: 0, busy: true };
    }
    // Never leave a running translation without a way to stop it, even when
    // the page could not be reached: that button is the only brake there is.
    if ((!response || !response.ok) && !(tabState && tabState.status === 'translated')) {
      el.button.disabled = true;
      // The background injects the content scripts on demand; when even that
      // fails the page itself blocks them, so the only way out is a reload.
      const unreachable = response && response.error && response.error.code === 'NO_CONTENT_SCRIPT';
      el.status.textContent = t(unreachable ? 'popup.commandFailed' : 'popup.unsupported');
      return;
    }
    render();
    if (!isSettled(tabState)) startPolling();
  }

  init();
  return { render };
}
