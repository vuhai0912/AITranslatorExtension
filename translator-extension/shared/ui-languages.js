// Languages the extension's own screens are available in (locales/<code>.json).
// `label` is the native name shown in the picker, `name` the English name
// used for searching. Right-to-left scripts flip the page direction.
export const UI_LANGUAGES = [
  { code: 'en', name: 'English', label: 'English' },
  { code: 'vi', name: 'Vietnamese', label: 'Tiếng Việt' },
  { code: 'zh-CN', name: 'Simplified Chinese', label: '简体中文' },
  { code: 'zh-TW', name: 'Traditional Chinese (Taiwan)', label: '繁體中文 (台灣)' },
  { code: 'zh-HK', name: 'Traditional Chinese (Hong Kong)', label: '繁體中文 (香港)' },
  { code: 'ja', name: 'Japanese', label: '日本語' },
  { code: 'ko', name: 'Korean', label: '한국어' },
  { code: 'es', name: 'Spanish', label: 'Español' },
  { code: 'fr', name: 'French', label: 'Français' },
  { code: 'de', name: 'German', label: 'Deutsch' },
  { code: 'it', name: 'Italian', label: 'Italiano' },
  { code: 'pt-BR', name: 'Portuguese (Brazil)', label: 'Português (Brasil)' },
  { code: 'pt-PT', name: 'Portuguese (Portugal)', label: 'Português (Portugal)' },
  { code: 'ru', name: 'Russian', label: 'Русский' },
  { code: 'tr', name: 'Turkish', label: 'Türkçe' },
  { code: 'id', name: 'Indonesian', label: 'Bahasa Indonesia' },
  { code: 'th', name: 'Thai', label: 'ไทย' },
  { code: 'hi', name: 'Hindi', label: 'हिन्दी' },
  { code: 'ar', name: 'Arabic', label: 'العربية', rtl: true },
  { code: 'fa', name: 'Persian', label: 'فارسی', rtl: true },
  { code: 'he', name: 'Hebrew', label: 'עברית', rtl: true },
];

export const DEFAULT_UI_LANGUAGE = 'en';

// Maps any BCP 47 tag to a supported UI language: exact match first, then the
// base language ("fr-CA" -> "fr", "zh" -> "zh-CN"), else the default.
export function normalizeUiLanguage(code) {
  if (typeof code !== 'string' || !code.trim()) return DEFAULT_UI_LANGUAGE;
  const wanted = code.trim().replace('_', '-');
  const exact = UI_LANGUAGES.find((l) => l.code.toLowerCase() === wanted.toLowerCase());
  if (exact) return exact.code;
  const base = wanted.split('-')[0].toLowerCase();
  const byBase = UI_LANGUAGES.find((l) => l.code.split('-')[0].toLowerCase() === base);
  return byBase ? byBase.code : DEFAULT_UI_LANGUAGE;
}

export function isRtlUiLanguage(code) {
  const language = UI_LANGUAGES.find((l) => l.code === code);
  return Boolean(language && language.rtl);
}
