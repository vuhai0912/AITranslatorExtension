import { createLanguageDropdown } from '../shared/language-dropdown.js';
import { localizedLanguageOptions } from '../shared/supported-languages.js';
import { AUTO_SOURCE, buildSourceLanguageOptions, effectiveSourceLanguage } from '../shared/source-language-options.js';
import { withFlags, flagUrlFor } from '../shared/language-flags.js';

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

  // The automatic entry borrows the detected language's flag, so the closed
  // control reads "flag + English" once something was typed.
  const sourceOptions = () => {
    const options = withFlags(buildSourceLanguageOptions({ uiLang, detectedCode, t }));
    const detected = effectiveSourceLanguage(AUTO_SOURCE, detectedCode);
    options[0].flag = detected ? flagUrlFor(detected) : null;
    return options;
  };
  const source = createLanguageDropdown(sourceHost, {
    languages: sourceOptions(),
    value: sourceValue,
    strings: strings(),
    labelledBy: 'sourceLanguageLabel',
    icons: true,
    onChange: () => {
      renderSwap();
      onChange();
    },
  });
  const target = createLanguageDropdown(targetHost, {
    languages: withFlags(localizedLanguageOptions(uiLang)),
    value: targetValue,
    strings: strings(),
    labelledBy: 'targetLanguageLabel',
    icons: true,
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
    source.setLanguages(sourceOptions());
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
      target.setLanguages(withFlags(localizedLanguageOptions(lang)));
      target.setStrings(strings());
    },
  };
}
