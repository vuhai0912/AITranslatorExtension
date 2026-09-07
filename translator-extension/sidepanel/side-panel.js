import { populateLanguageSelect } from '../shared/language-select-renderer.js';
import { bindThemeAndLanguage } from '../shared/ui-theme-and-language.js';
import { translationErrorMessage } from '../shared/translation-error-messages.js';
import { findLanguageByCode } from '../shared/supported-languages.js';
import { detectTextLanguage } from './side-panel-language-detection.js';
import { createDraftStore } from './side-panel-draft-store.js';

const MAX_CHARS = 5000; // must match TRANSLATOR_MAX_TEXT_CHARS on the server
const DETECT_DEBOUNCE_MS = 400;
const COPIED_FEEDBACK_MS = 1500;

const STRINGS = {
  vi: {
    unknownLanguage: 'Không xác định',
    noText: 'Chưa có văn bản',
    empty: 'Nhập văn bản cần dịch trước.',
    tooLong: `Văn bản quá dài (tối đa ${MAX_CHARS} ký tự).`,
    translating: 'Đang dịch...',
    translate: 'Dịch',
    copy: 'Sao chép',
    copied: 'Đã sao chép',
    sourceAi: 'AI',
    sourceFallback: 'Google (dự phòng)',
  },
  en: {
    unknownLanguage: 'Unknown',
    noText: 'No text yet',
    empty: 'Enter some text first.',
    tooLong: `Text is too long (${MAX_CHARS} characters max).`,
    translating: 'Translating...',
    translate: 'Translate',
    copy: 'Copy',
    copied: 'Copied',
    sourceAi: 'AI',
    sourceFallback: 'Google (fallback)',
  },
};

const el = {
  sourceText: document.getElementById('sourceText'),
  charCount: document.getElementById('charCount'),
  detectedLang: document.getElementById('detectedLang'),
  targetLanguage: document.getElementById('targetLanguage'),
  translateBtn: document.getElementById('translateBtn'),
  translateBtnLabel: document.getElementById('translateBtnLabel'),
  swapBtn: document.getElementById('swapBtn'),
  copyBtn: document.getElementById('copyBtn'),
  errorBanner: document.getElementById('errorBanner'),
  resultSection: document.getElementById('resultSection'),
  resultSource: document.getElementById('resultSource'),
  resultText: document.getElementById('resultText'),
};

let uiLang = 'vi';
let detected = null; // { code, language, reliable } or null
let detectTimer = null;
let translating = false;
const draftStore = createDraftStore({ storage: chrome.storage.session });

const t = (key) => (STRINGS[uiLang] || STRINGS.vi)[key];

function showError(message) {
  el.errorBanner.textContent = message;
  el.errorBanner.classList.remove('hidden');
}

function clearError() {
  el.errorBanner.classList.add('hidden');
  el.errorBanner.textContent = '';
}

function updateCharCount() {
  const length = el.sourceText.value.length;
  el.charCount.textContent = `${length} / ${MAX_CHARS}`;
  el.charCount.classList.toggle('over-limit', length > MAX_CHARS);
}

function renderDetectedLanguage() {
  if (!el.sourceText.value.trim()) {
    el.detectedLang.textContent = t('noText');
    return;
  }
  el.detectedLang.textContent = detected ? detected.language.label : t('unknownLanguage');
}

async function runLanguageDetection() {
  detected = await detectTextLanguage(el.sourceText.value);
  renderDetectedLanguage();
}

function scheduleLanguageDetection() {
  clearTimeout(detectTimer);
  detectTimer = setTimeout(runLanguageDetection, DETECT_DEBOUNCE_MS);
}

function saveDraft() {
  draftStore.save({ text: el.sourceText.value, targetLang: el.targetLanguage.value });
}

function setTranslating(value) {
  translating = value;
  el.translateBtn.disabled = value;
  el.translateBtnLabel.textContent = value ? t('translating') : t('translate');
}

function showResult({ translation, source }) {
  el.resultText.textContent = translation;
  const fallback = source === 'google-fallback';
  el.resultSource.textContent = fallback ? t('sourceFallback') : t('sourceAi');
  el.resultSource.classList.toggle('fallback', fallback);
  el.resultSection.classList.remove('hidden');
  el.swapBtn.disabled = false;
}

async function translate() {
  if (translating) return;
  const text = el.sourceText.value.trim();
  clearError();
  if (!text) return showError(t('empty'));
  if (text.length > MAX_CHARS) return showError(t('tooLong'));

  setTranslating(true);
  try {
    const response = await chrome.runtime.sendMessage({
      action: 'translateText',
      text,
      targetLang: el.targetLanguage.value,
      sourceLang: detected ? detected.code : undefined,
    });
    if (response && response.ok) {
      showResult(response);
    } else {
      showError(translationErrorMessage((response && response.error) || { code: 'NETWORK_ERROR' }, uiLang));
    }
  } catch (error) {
    showError(translationErrorMessage({ code: 'NETWORK_ERROR' }, uiLang));
  } finally {
    setTranslating(false);
  }
}

function swapDirection() {
  const translation = el.resultText.textContent;
  if (!translation) return;
  const previousTarget = el.targetLanguage.value;
  el.sourceText.value = translation;
  if (detected && findLanguageByCode(detected.code)) {
    el.targetLanguage.value = findLanguageByCode(detected.code).code;
  }
  if (el.targetLanguage.value === previousTarget && previousTarget !== 'en') {
    el.targetLanguage.value = 'en';
  }
  el.resultSection.classList.add('hidden');
  el.resultText.textContent = '';
  el.swapBtn.disabled = true;
  updateCharCount();
  runLanguageDetection();
  saveDraft();
}

async function copyResult() {
  const text = el.resultText.textContent;
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    el.copyBtn.textContent = t('copied');
    setTimeout(() => {
      el.copyBtn.textContent = t('copy');
    }, COPIED_FEEDBACK_MS);
  } catch (_error) {
    showError(translationErrorMessage({ code: 'CLIPBOARD_ERROR' }, uiLang));
  }
}

async function init() {
  const [sync, draft] = await Promise.all([
    chrome.storage.sync.get(['targetLangCode']),
    draftStore.load(),
  ]);
  populateLanguageSelect(el.targetLanguage, (draft && draft.targetLang) || sync.targetLangCode || 'vi');
  if (draft && draft.text) {
    el.sourceText.value = draft.text;
    runLanguageDetection();
  }
  updateCharCount();

  bindThemeAndLanguage(({ uiLang: nextLang }) => {
    uiLang = nextLang;
    renderDetectedLanguage();
    if (!translating) el.translateBtnLabel.textContent = t('translate');
  });

  el.sourceText.addEventListener('input', () => {
    updateCharCount();
    scheduleLanguageDetection();
    saveDraft();
  });
  el.sourceText.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      translate();
    }
  });
  el.targetLanguage.addEventListener('change', saveDraft);
  el.translateBtn.addEventListener('click', translate);
  el.swapBtn.addEventListener('click', swapDirection);
  el.copyBtn.addEventListener('click', copyResult);
  window.addEventListener('beforeunload', () => {
    draftStore.flush();
  });
}

init();
