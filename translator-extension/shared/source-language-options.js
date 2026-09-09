import { localizedLanguageOptions, localizedLanguageName, findLanguageByCode } from './supported-languages.js';
import { withFlags, flagUrlFor } from './language-flags.js';

// Entries of the "From" picker (popup and side panel): automatic detection first (its
// label names what was detected), then every language so the user can
// correct a wrong detection. Pure functions, unit tested.
export const AUTO_SOURCE = 'auto';

// flags: add each entry's flag; the automatic entry borrows the detected
// language's flag so the closed control reads "flag + English".
export function buildSourceLanguageOptions({ uiLang, detectedCode, t, flags = false }) {
  const detected = detectedCode ? findLanguageByCode(detectedCode) : null;
  const detectedName = detected ? localizedLanguageName(detected.code, uiLang) : '';
  const auto = {
    code: AUTO_SOURCE,
    name: 'Auto detect',
    label: detectedName ? t('popup.autoDetectWith', { language: detectedName }) : t('popup.autoDetect'),
    shortLabel: detectedName || t('popup.autoDetect'),
  };
  const options = [auto, ...localizedLanguageOptions(uiLang)];
  if (!flags) return options;
  const flagged = withFlags(options);
  flagged[0].flag = detected ? flagUrlFor(detected.code) : null;
  return flagged;
}

// The language actually sent as the source: the user's pick, else the
// detected one, else null (let the server detect).
export function effectiveSourceLanguage(selected, detectedCode) {
  if (selected && selected !== AUTO_SOURCE) return selected;
  const detected = detectedCode ? findLanguageByCode(detectedCode) : null;
  return detected ? detected.code : null;
}
