import { populateLanguageSelect } from './shared/language-select-renderer.js';
import { findLanguageByCode, languageDisplayLabel } from './shared/supported-languages.js';
import { translationErrorMessage } from './shared/translation-error-messages.js';

// "Translate this page" controls in the popup: target language, display
// mode, one button that toggles between translating and showing the
// original, and status/error lines fed by the background's per-tab state.
const POLL_MS = 700;
const STRINGS = {
  vi: {
    translate: 'Dịch trang này',
    restore: 'Hiện bản gốc',
    working: 'Đang dịch...',
    detected: (label) => `Phát hiện: ${label}`,
    sameLanguage: (label) => `Trang đang là ${label}. Chọn ngôn ngữ khác để dịch.`,
    progress: (done, total) => `Đã dịch ${done}/${total} đoạn`,
    paused: (seconds) => `Tạm dừng vì giới hạn, tiếp tục sau ${seconds} giây`,
    noText: 'Trang này không có văn bản để dịch.',
    unsupported: 'Không dịch được trang này (trang hệ thống hoặc chưa tải xong).',
    failed: 'Không gửi được lệnh dịch. Tải lại trang rồi thử lại.',
  },
  en: {
    translate: 'Translate this page',
    restore: 'Show original',
    working: 'Translating...',
    detected: (label) => `Detected: ${label}`,
    sameLanguage: (label) => `The page is already in ${label}. Pick another language.`,
    progress: (done, total) => `Translated ${done}/${total} segments`,
    paused: (seconds) => `Paused by the rate limit, resuming in ${seconds} seconds`,
    noText: 'This page has no text to translate.',
    unsupported: 'This page cannot be translated (system page or still loading).',
    failed: 'Could not reach the page. Reload it and try again.',
  },
};

export function bindPageTranslationControls({ tab, getUiLang }) {
  const el = {
    select: document.getElementById('pageTargetLanguage'),
    modeInputs: [...document.querySelectorAll('input[name="pageTranslateMode"]')],
    button: document.getElementById('translatePageBtn'),
    label: document.getElementById('translatePageLabel'),
    status: document.getElementById('pageTranslateStatus'),
    error: document.getElementById('pageTranslateError'),
  };
  const t = (key, ...args) => {
    const value = (STRINGS[getUiLang()] || STRINGS.vi)[key];
    return typeof value === 'function' ? value(...args) : value;
  };
  let detection = null;
  let tabState = null;
  let pollTimer = null;

  const selectedMode = () => (el.modeInputs.find((input) => input.checked) || {}).value || 'bilingual';
  const sameLanguage = () => {
    if (!detection || !detection.lang) return false;
    const detected = findLanguageByCode(detection.lang);
    return Boolean(detected && detected.code === el.select.value);
  };

  function showError(error) {
    if (!error) {
      el.error.classList.add('hidden');
      el.error.textContent = '';
      return;
    }
    el.error.textContent = translationErrorMessage(error, getUiLang());
    el.error.classList.remove('hidden');
  }

  function renderIdle() {
    el.label.textContent = t('translate');
    showError(null);
    if (!detection || !detection.hasText) {
      el.button.disabled = true;
      el.status.textContent = t('noText');
      return;
    }
    if (sameLanguage()) {
      el.button.disabled = true;
      el.status.textContent = t('sameLanguage', languageDisplayLabel(detection.lang));
      return;
    }
    el.button.disabled = false;
    el.status.textContent = detection.lang ? t('detected', languageDisplayLabel(detection.lang)) : '';
  }

  function renderTranslated() {
    el.button.disabled = false;
    el.label.textContent = t('restore');
    const { done = 0, total = 0, busy, pausedUntil = 0, error } = tabState || {};
    const pauseSeconds = Math.ceil((pausedUntil - Date.now()) / 1000);
    if (pauseSeconds > 0) {
      el.status.textContent = `${t('paused', pauseSeconds)}. ${t('progress', done, total)}`;
    } else {
      el.status.textContent = busy || done < total ? `${t('working')} ${t('progress', done, total)}` : t('progress', done, total);
    }
    showError(error);
  }

  function render() {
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
      targetLang: el.select.value,
      mode: selectedMode(),
      sourceLang: detection && detection.lang ? detection.lang : undefined,
    });
    if (!response || !response.ok) {
      el.status.textContent = t('failed');
      el.button.disabled = false;
      return;
    }
    tabState = command === 'start'
      ? { status: 'translated', targetLang: el.select.value, mode: selectedMode(), done: 0, total: 0, busy: true }
      : null;
    render();
    if (command === 'start') startPolling();
  }

  async function init() {
    const stored = await chrome.storage.sync.get(['pageTargetLangCode', 'targetLangCode', 'pageTranslateMode']);
    populateLanguageSelect(el.select, stored.pageTargetLangCode || stored.targetLangCode || 'vi');
    const mode = stored.pageTranslateMode === 'replace' ? 'replace' : 'bilingual';
    for (const input of el.modeInputs) input.checked = input.value === mode;

    el.select.addEventListener('change', () => {
      chrome.storage.sync.set({ pageTargetLangCode: el.select.value });
      render();
    });
    for (const input of el.modeInputs) {
      input.addEventListener('change', () => chrome.storage.sync.set({ pageTranslateMode: selectedMode() }));
    }
    el.button.addEventListener('click', () => sendCommand(tabState && tabState.status === 'translated' ? 'restore' : 'start'));
    window.addEventListener('unload', stopPolling);

    if (!tab || !/^(https?|file):/.test(tab.url || '')) {
      el.button.disabled = true;
      el.status.textContent = t('unsupported');
      return;
    }
    const response = await chrome.runtime.sendMessage({ action: 'pageTranslation:queryTab', tabId: tab.id });
    if (!response || !response.ok) {
      el.button.disabled = true;
      el.status.textContent = t('unsupported');
      return;
    }
    detection = response.detection;
    tabState = response.state;
    render();
    if (!isSettled(tabState)) startPolling();
  }

  init();
  return { render };
}
