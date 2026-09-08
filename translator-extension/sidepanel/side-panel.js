import { createLanguageDropdown } from '../shared/language-dropdown.js';
import { bindThemeAndLanguage } from '../shared/ui-theme-and-language.js';
import { translationErrorMessage } from '../shared/translation-error-messages.js';
import { findLanguageByCode, localizedLanguageOptions } from '../shared/supported-languages.js';
import { SETTINGS_DEFAULTS } from '../shared/settings-store.js';
import { createTranslator } from '../shared/i18n.js';
import { detectTextLanguage } from './side-panel-language-detection.js';
import { createDraftStore } from './side-panel-draft-store.js';

const MAX_CHARS = 5000; // must match TRANSLATOR_MAX_TEXT_CHARS on the server
const DETECT_DEBOUNCE_MS = 400;
const COPIED_FEEDBACK_MS = 1500;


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

let uiLang = 'en';
let translator = createTranslator({}); // replaced once the catalog is loaded; keys show until then
let targetLanguage = null; // language picker, created in init()
let detected = null; // { code, language, reliable } or null
let detectTimer = null;
let translating = false;
const draftStore = createDraftStore({ storage: chrome.storage.session });

const t = (key, params) => translator(key, params);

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
    el.detectedLang.textContent = t('sidePanel.noText');
    return;
  }
  el.detectedLang.textContent = detected ? detected.language.label : t('sidePanel.unknownLanguage');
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
  draftStore.save({ text: el.sourceText.value, targetLang: targetLanguage.value });
}

function setTranslating(value) {
  translating = value;
  el.translateBtn.disabled = value;
  el.translateBtnLabel.textContent = value ? t('sidePanel.translating') : t('sidePanel.translate');
}

function showResult({ translation, source }) {
  el.resultText.textContent = translation;
  const fallback = source === 'google-fallback';
  el.resultSource.textContent = fallback ? t('sidePanel.sourceFallback') : t('sidePanel.sourceAi');
  el.resultSource.classList.toggle('fallback', fallback);
  el.resultSection.classList.remove('hidden');
  el.swapBtn.disabled = false;
}

async function translate() {
  if (translating) return;
  const text = el.sourceText.value.trim();
  clearError();
  if (!text) return showError(t('sidePanel.empty'));
  if (text.length > MAX_CHARS) return showError(t('sidePanel.tooLong', { max: MAX_CHARS }));

  setTranslating(true);
  try {
    const response = await chrome.runtime.sendMessage({
      action: 'translateText',
      text,
      targetLang: targetLanguage.value,
      sourceLang: detected ? detected.code : undefined,
    });
    if (response && response.ok) {
      showResult(response);
    } else {
      showError(translationErrorMessage((response && response.error) || { code: 'NETWORK_ERROR' }, translator));
    }
  } catch (error) {
    showError(translationErrorMessage({ code: 'NETWORK_ERROR' }, translator));
  } finally {
    setTranslating(false);
  }
}

function swapDirection() {
  const translation = el.resultText.textContent;
  if (!translation) return;
  const previousTarget = targetLanguage.value;
  el.sourceText.value = translation;
  if (detected && findLanguageByCode(detected.code)) {
    targetLanguage.value = findLanguageByCode(detected.code).code;
  }
  if (targetLanguage.value === previousTarget && previousTarget !== 'en') {
    targetLanguage.value = 'en';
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
    el.copyBtn.textContent = t('sidePanel.copied');
    setTimeout(() => {
      el.copyBtn.textContent = t('sidePanel.copy');
    }, COPIED_FEEDBACK_MS);
  } catch (_error) {
    showError(translationErrorMessage({ code: 'CLIPBOARD_ERROR' }, translator));
  }
}

async function init() {
  const [sync, draft] = await Promise.all([
    chrome.storage.sync.get(['targetLangCode']),
    draftStore.load(),
  ]);
  targetLanguage = createLanguageDropdown(el.targetLanguage, {
    languages: localizedLanguageOptions(uiLang),
    value: (draft && draft.targetLang) || sync.targetLangCode || SETTINGS_DEFAULTS.targetLangCode,
    strings: { search: t('picker.search'), noResults: t('picker.noResults') },
    labelledBy: 'targetLanguageLabel',
    onChange: saveDraft,
  });
  if (draft && draft.text) {
    el.sourceText.value = draft.text;
    runLanguageDetection();
  }
  updateCharCount();

  // Handlers are wired only after the first catalog is applied so no click
  // can run with untranslated keys.
  await bindThemeAndLanguage(({ uiLang: nextLang, t: nextT }) => {
    uiLang = nextLang;
    translator = nextT;
    targetLanguage.setLanguages(localizedLanguageOptions(uiLang));
    targetLanguage.setStrings({ search: t('picker.search'), noResults: t('picker.noResults') });
    renderDetectedLanguage();
    if (!translating) el.translateBtnLabel.textContent = t('sidePanel.translate');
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
  el.translateBtn.addEventListener('click', translate);
  el.swapBtn.addEventListener('click', swapDirection);
  el.copyBtn.addEventListener('click', copyResult);
  window.addEventListener('beforeunload', () => {
    draftStore.flush();
  });
}

init();
