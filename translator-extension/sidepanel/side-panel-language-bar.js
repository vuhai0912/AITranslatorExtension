import { createLanguageDropdown } from '../shared/language-dropdown.js';
import { localizedLanguageOptions } from '../shared/supported-languages.js';
import { AUTO_SOURCE, buildSourceLanguageOptions, effectiveSourceLanguage } from '../shared/source-language-options.js';

// Language bar of the side panel, laid out like Google Translate and DeepL:
// a "From" picker (automatic detection first, its label naming what was
// detected), a swap button, a "To" picker. Swapping exchanges the two
// languages; the panel decides what happens to the text.
export function createLanguageBar({
  sourceHost, targetHost, swapButton, uiLang: initialUiLang, targetValue, sourceValue = AUTO_SOURCE, getT, onChange, onSwap,
}) {
  let uiLang = initialUiLang;
  let detectedCode = null;
  let sourceOptionsFor = ''; // interface language + detection the source entries were built for
  const t = (key, params) => getT()(key, params);
  const strings = () => ({ search: t('picker.search'), noResults: t('picker.noResults') });

  const source = createLanguageDropdown(sourceHost, {
    languages: buildSourceLanguageOptions({ uiLang, detectedCode, t }),
    value: sourceValue,
    strings: strings(),
    labelledBy: 'sourceLanguageLabel',
    onChange: () => {
      renderSwap();
      onChange();
    },
  });
  const target = createLanguageDropdown(targetHost, {
    languages: localizedLanguageOptions(uiLang),
    value: targetValue,
    strings: strings(),
    labelledBy: 'targetLanguageLabel',
    onChange: () => {
      renderSwap();
      onChange();
    },
  });

  // The user's pick, else the detected language, else null.
  const sourceCode = () => effectiveSourceLanguage(source.value, detectedCode);

  function renderSwap() {
    const from = sourceCode();
    swapButton.disabled = !from || from === target.value;
  }

  function renderSourceOptions() {
    const key = `${uiLang}|${detectedCode || ''}`;
    if (sourceOptionsFor === key) return;
    sourceOptionsFor = key;
    source.setLanguages(buildSourceLanguageOptions({ uiLang, detectedCode, t }));
    source.setStrings(strings());
  }

  swapButton.addEventListener('click', () => {
    const from = sourceCode();
    if (!from) return;
    const to = target.value;
    target.value = from;
    source.value = to; // explicit: the text now expected in the box is in the old target language
    renderSwap();
    onSwap();
  });

  renderSwap();
  return {
    source,
    target,
    sourceCode,
    isAuto: () => source.value === AUTO_SOURCE,
    setDetected(code) {
      detectedCode = code || null;
      renderSourceOptions();
      renderSwap();
    },
    setUiLang(lang) {
      uiLang = lang;
      sourceOptionsFor = '';
      renderSourceOptions();
      target.setLanguages(localizedLanguageOptions(lang));
      target.setStrings(strings());
    },
  };
}
