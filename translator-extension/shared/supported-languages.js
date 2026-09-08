// Single source of truth for the target-language list used by the popup and
// the side panel. `code` is what the server and Google endpoint receive,
// `name` is the English name (kept for the AI prompt), `label` is what the
// user sees in the dropdown.
export const SUPPORTED_LANGUAGES = [
  { code: 'vi', name: 'Vietnamese', label: 'Tiếng Việt' },
  { code: 'en', name: 'English', label: 'English' },
  { code: 'zh-TW', name: 'Traditional Chinese', label: '繁體中文 (Traditional Chinese)' },
  { code: 'zh-CN', name: 'Simplified Chinese', label: '中文 (Simplified Chinese)' },
  { code: 'ko', name: 'Korean', label: '한국어 (Korean)' },
  { code: 'ru', name: 'Russian', label: 'Русский (Russian)' },
  { code: 'ja', name: 'Japanese', label: '日本語 (Japanese)' },
  { code: 'th', name: 'Thai', label: 'ไทย (Thai)' },
  { code: 'lo', name: 'Lao', label: 'ລາວ (Lao)' },
  { code: 'km', name: 'Khmer', label: 'ភាសាខ្មែរ (Khmer)' },
  { code: 'af', name: 'Afrikaans', label: 'Afrikaans' },
  { code: 'ar', name: 'Arabic', label: 'العربية (Arabic)' },
  { code: 'bn', name: 'Bengali', label: 'বাংলা (Bengali)' },
  { code: 'bg', name: 'Bulgarian', label: 'Български (Bulgarian)' },
  { code: 'cs', name: 'Czech', label: 'Čeština (Czech)' },
  { code: 'da', name: 'Danish', label: 'Dansk (Danish)' },
  { code: 'de', name: 'German', label: 'Deutsch (German)' },
  { code: 'el', name: 'Greek', label: 'Ελληνικά (Greek)' },
  { code: 'es', name: 'Spanish', label: 'Español (Spanish)' },
  { code: 'et', name: 'Estonian', label: 'Eesti (Estonian)' },
  { code: 'fa', name: 'Persian', label: 'فارسی (Persian)' },
  { code: 'fi', name: 'Finnish', label: 'Suomi (Finnish)' },
  { code: 'fr', name: 'French', label: 'Français (French)' },
  { code: 'he', name: 'Hebrew', label: 'עברית (Hebrew)' },
  { code: 'hi', name: 'Hindi', label: 'हिन्दी (Hindi)' },
  { code: 'hr', name: 'Croatian', label: 'Hrvatski (Croatian)' },
  { code: 'hu', name: 'Hungarian', label: 'Magyar (Hungarian)' },
  { code: 'id', name: 'Indonesian', label: 'Bahasa Indonesia' },
  { code: 'it', name: 'Italian', label: 'Italiano (Italian)' },
  { code: 'lt', name: 'Lithuanian', label: 'Lietuvių (Lithuanian)' },
  { code: 'lv', name: 'Latvian', label: 'Latviešu (Latvian)' },
  { code: 'ms', name: 'Malay', label: 'Bahasa Melayu' },
  { code: 'mt', name: 'Maltese', label: 'Malti (Maltese)' },
  { code: 'my', name: 'Burmese', label: 'မြန်မာစာ (Burmese)' },
  { code: 'nl', name: 'Dutch', label: 'Nederlands (Dutch)' },
  { code: 'no', name: 'Norwegian', label: 'Norsk (Norwegian)' },
  { code: 'pa', name: 'Punjabi', label: 'ਪੰਜਾਬੀ (Punjabi)' },
  { code: 'pl', name: 'Polish', label: 'Polski (Polish)' },
  { code: 'pt', name: 'Portuguese', label: 'Português (Portuguese)' },
  { code: 'ro', name: 'Romanian', label: 'Română (Romanian)' },
  { code: 'si', name: 'Sinhala', label: 'සිංහල (Sinhala)' },
  { code: 'sk', name: 'Slovak', label: 'Slovenčina (Slovak)' },
  { code: 'sl', name: 'Slovene', label: 'Slovenščina (Slovene)' },
  { code: 'sr', name: 'Serbian', label: 'Српски (Serbian)' },
  { code: 'sv', name: 'Swedish', label: 'Svenska (Swedish)' },
  { code: 'sw', name: 'Swahili', label: 'Kiswahili (Swahili)' },
  { code: 'ku', name: 'Kurdish', label: 'Kurdî (Kurdish)' },
  { code: 'ta', name: 'Tamil', label: 'தமிழ் (Tamil)' },
  { code: 'te', name: 'Telugu', label: 'తెలుగు (Telugu)' },
  { code: 'fil', name: 'Filipino', label: 'Filipino' },
  { code: 'tr', name: 'Turkish', label: 'Türkçe (Turkish)' },
  { code: 'uk', name: 'Ukrainian', label: 'Українська (Ukrainian)' },
  { code: 'ur', name: 'Urdu', label: 'اردو (Urdu)' },
  { code: 'hmn', name: 'Hmong', label: 'Hmong' },
  { code: 'ml', name: 'Malayalam', label: 'മലയാളം (Malayalam)' },
];

// Codes returned by chrome.i18n.detectLanguage / older Google APIs that differ
// from the codes in the list above.
const LEGACY_CODE_ALIASES = {
  iw: 'he',
  tl: 'fil',
  in: 'id',
  nb: 'no',
  nn: 'no',
  zh: 'zh-CN',
  'zh-hans': 'zh-CN',
  'zh-hant': 'zh-TW',
};

const byLowerCode = new Map(SUPPORTED_LANGUAGES.map((language) => [language.code.toLowerCase(), language]));

function lookupLower(lowerCode) {
  const direct = byLowerCode.get(lowerCode);
  if (direct) return direct;
  const alias = LEGACY_CODE_ALIASES[lowerCode];
  return alias ? byLowerCode.get(alias.toLowerCase()) || null : null;
}

// Resolves a language code (any case, optional region, legacy aliases) to a
// list entry, or null when the language is not supported.
export function findLanguageByCode(code) {
  if (typeof code !== 'string') return null;
  const lower = code.trim().toLowerCase();
  if (!lower) return null;
  const exact = lookupLower(lower);
  if (exact) return exact;
  const base = lower.split(/[-_]/)[0];
  return base !== lower ? lookupLower(base) : null;
}

// Language name in the interface language, e.g. "Tiếng Nhật" for "ja" when
// the UI is Vietnamese. Intl.DisplayNames ships with Chrome; the stored label
// is the fallback.
const displayNamesCache = new Map();

function displayNamesFor(uiLang) {
  const key = uiLang || 'en';
  if (!displayNamesCache.has(key)) {
    try {
      displayNamesCache.set(key, new Intl.DisplayNames([key], { type: 'language' }));
    } catch (_error) {
      displayNamesCache.set(key, null); // unknown tag or no Intl support: labels fall back
    }
  }
  return displayNamesCache.get(key);
}

export function localizedLanguageName(code, uiLang) {
  const language = findLanguageByCode(code);
  const fallback = language ? language.label.replace(/\s*\([^)]*\)\s*$/, '') : String(code || '');
  const names = displayNamesFor(uiLang);
  if (!names) return fallback;
  try {
    const localized = names.of(language ? language.code : code);
    return localized && localized !== code ? localized : fallback;
  } catch (_error) {
    return fallback;
  }
}

// Picker entries with labels "Localized name (native name)" for the given UI language.
export function localizedLanguageOptions(uiLang) {
  return SUPPORTED_LANGUAGES.map((language) => {
    const native = language.label.replace(/\s*\([^)]*\)\s*$/, '');
    const localized = localizedLanguageName(language.code, uiLang);
    let label = language.label;
    if (localized && localized.toLowerCase() !== native.toLowerCase()) {
      label = localized.includes('(') ? `${localized} - ${native}` : `${localized} (${native})`;
    } else if (localized) {
      label = localized;
    }
    return { ...language, label, shortLabel: localized || native };
  });
}

export function languageDisplayLabel(code) {
  const language = findLanguageByCode(code);
  return language ? language.label : String(code);
}
