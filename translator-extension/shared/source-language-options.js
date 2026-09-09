import { localizedLanguageOptions, localizedLanguageName, findLanguageByCode } from './supported-languages.js';

// Entries of the "From" picker (popup and side panel): automatic detection first (its
// label names what was detected), then every language so the user can
// correct a wrong detection. Pure functions, unit tested.
export const AUTO_SOURCE = 'auto';

export function buildSourceLanguageOptions({ uiLang, detectedCode, t }) {
  const detected = detectedCode ? findLanguageByCode(detectedCode) : null;
  const detectedName = detected ? localizedLanguageName(detected.code, uiLang) : '';
  const auto = {
    code: AUTO_SOURCE,
    name: 'Auto detect',
    label: detectedName ? t('popup.autoDetectWith', { language: detectedName }) : t('popup.autoDetect'),
    shortLabel: detectedName || t('popup.autoDetect'),
  };
  return [auto, ...localizedLanguageOptions(uiLang)];
}

// The language actually sent as the source: the user's pick, else the
// detected one, else null (let the server detect).
export function effectiveSourceLanguage(selected, detectedCode) {
  if (selected && selected !== AUTO_SOURCE) return selected;
  const detected = detectedCode ? findLanguageByCode(detectedCode) : null;
  return detected ? detected.code : null;
}
