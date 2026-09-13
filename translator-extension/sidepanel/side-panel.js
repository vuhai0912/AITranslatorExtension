import { bindThemeAndLanguage } from '../shared/ui-theme-and-language.js';
import { translationErrorMessage } from '../shared/translation-error-messages.js';
import { SETTINGS_DEFAULTS } from '../shared/settings-store.js';
import { createTranslator } from '../shared/i18n.js';
import { detectTextLanguage } from './side-panel-language-detection.js';
import { createDraftStore } from './side-panel-draft-store.js';
import { createLanguageBar } from './side-panel-language-bar.js';
import { createResultCard } from './side-panel-result-card.js';
import { requestTextTranslation } from '../shared/text-translation-request.js';

const MAX_CHARS = 5000; // must match TRANSLATOR_MAX_TEXT_CHARS on the server
const DETECT_DEBOUNCE_MS = 400;

const el = {
  sourceText: document.getElementById('sourceText'),
  charCount: document.getElementById('charCount'),
  clearBtn: document.getElementById('clearBtn'),
  translateBtn: document.getElementById('translateBtn'),
  translateBtnLabel: document.getElementById('translateBtnLabel'),
  swapBtn: document.getElementById('swapBtn'),
  errorBanner: document.getElementById('errorBanner'),
};

let uiLang = 'en';
let translator = createTranslator({}); // replaced once the catalog is loaded; keys show until then
let bar = null; // language bar (From / swap / To), created in init()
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

const resultCard = createResultCard({
  section: document.getElementById('resultSection'),
  languageEl: document.getElementById('resultLang'),
  badgeEl: document.getElementById('resultSource'),
  textEl: document.getElementById('resultText'),
  copyButton: document.getElementById('copyBtn'),
  getT: () => translator,
  getUiLang: () => uiLang,
  onError: showError,
});

function updateCharCount() {
  const length = el.sourceText.value.length;
  el.charCount.textContent = `${length} / ${MAX_CHARS}`;
  el.charCount.classList.toggle('over-limit', length > MAX_CHARS);
  el.clearBtn.classList.toggle('hidden', length === 0);
}

async function runLanguageDetection() {
  detected = await detectTextLanguage(el.sourceText.value);
  bar.setDetected(detected ? detected.code : null);
}

function scheduleLanguageDetection() {
  clearTimeout(detectTimer);
  detectTimer = setTimeout(runLanguageDetection, DETECT_DEBOUNCE_MS);
}

function saveDraft() {
  draftStore.save({
    text: el.sourceText.value,
    targetLang: bar.target.value,
    sourceLang: bar.isAuto() ? undefined : bar.source.value,
  });
}

function setTranslating(value) {
  translating = value;
  el.translateBtn.disabled = value;
  el.translateBtnLabel.textContent = value ? t('sidePanel.translating') : t('sidePanel.translate');
}

async function translate() {
  if (translating) return;
  const text = el.sourceText.value.trim();
  clearError();
  if (!text) return showError(t('sidePanel.empty'));
  if (text.length > MAX_CHARS) return showError(t('sidePanel.tooLong', { max: MAX_CHARS }));

  setTranslating(true);
  try {
    // Over its own port: closing the side panel aborts the request on the server too.
    const response = await requestTextTranslation({
      text,
      targetLang: bar.target.value,
      sourceLang: bar.sourceCode() || undefined,
    });
    if (response && response.ok) {
      resultCard.show(response, bar.target.value);
    } else {
      showError(translationErrorMessage((response && response.error) || { code: 'NETWORK_ERROR' }, translator));
    }
  } catch (error) {
    showError(translationErrorMessage({ code: 'NETWORK_ERROR' }, translator));
  } finally {
    setTranslating(false);
  }
}

// The bar has already exchanged the languages; the translation, if any,
// becomes the new source text so the user can translate it back.
function handleSwap() {
  const translation = resultCard.text();
  if (translation) {
    el.sourceText.value = translation;
    resultCard.hide();
  }
  updateCharCount();
  runLanguageDetection();
  saveDraft();
}

function clearText() {
  el.sourceText.value = '';
  detected = null;
  bar.setDetected(null);
  resultCard.hide();
  clearError();
  updateCharCount();
  saveDraft();
  el.sourceText.focus();
}

async function init() {
  const [sync, draft] = await Promise.all([
    chrome.storage.sync.get(['targetLangCode']),
    draftStore.load(),
  ]);
  bar = createLanguageBar({
    sourceHost: document.getElementById('sourceLanguage'),
    targetHost: document.getElementById('targetLanguage'),
    swapButton: el.swapBtn,
    uiLang,
    targetValue: (draft && draft.targetLang) || sync.targetLangCode || SETTINGS_DEFAULTS.targetLangCode,
    sourceValue: (draft && draft.sourceLang) || undefined,
    getT: () => translator,
    onChange: saveDraft,
    onSwap: handleSwap,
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
    bar.setUiLang(uiLang);
    resultCard.renderLanguage();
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
  el.clearBtn.addEventListener('click', clearText);
  window.addEventListener('beforeunload', () => {
    draftStore.flush();
  });
}

init();
