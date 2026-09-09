// Flag shown next to a language in the side panel pickers. A language is not
// a country, so each entry is the flag readers most associate with it
// (English: United Kingdom, Spanish: Spain, Hindi: India). Hmong has no
// flag and shows none. Files live in flags/<country>.svg: flag-icons (MIT),
// with Serbia and Spain as their civil tricolours to keep the package small.
const FLAG_BY_LANGUAGE = {
  vi: 'vn', en: 'gb', 'zh-TW': 'tw', 'zh-CN': 'cn', ko: 'kr', ru: 'ru', ja: 'jp', th: 'th', lo: 'la', km: 'kh',
  af: 'za', ar: 'sa', bn: 'bd', bg: 'bg', cs: 'cz', da: 'dk', de: 'de', el: 'gr', es: 'es', et: 'ee', fa: 'ir',
  fi: 'fi', fr: 'fr', he: 'il', hi: 'in', hr: 'hr', hu: 'hu', id: 'id', it: 'it', lt: 'lt', lv: 'lv', ms: 'my',
  mt: 'mt', my: 'mm', nl: 'nl', no: 'no', pa: 'in', pl: 'pl', pt: 'pt', ro: 'ro', si: 'lk', sk: 'sk', sl: 'si',
  sr: 'rs', sv: 'se', sw: 'ke', ku: 'iq', ta: 'in', te: 'in', fil: 'ph', tr: 'tr', uk: 'ua', ur: 'pk', ml: 'in',
  'zh-HK': 'hk', 'pt-BR': 'br', 'pt-PT': 'pt', // interface languages that are not in the translation list
};

export const FLAGGED_LANGUAGE_CODES = Object.keys(FLAG_BY_LANGUAGE);

// Package-relative path of the flag file, or null when the language has none.
export function flagFileFor(languageCode) {
  const country = FLAG_BY_LANGUAGE[languageCode];
  return country ? `flags/${country}.svg` : null;
}

// Absolute URL inside the extension; the bare path under node (tests).
export function flagUrlFor(languageCode) {
  const file = flagFileFor(languageCode);
  if (!file) return null;
  const runtime = typeof chrome !== 'undefined' && chrome.runtime;
  return runtime && typeof runtime.getURL === 'function' ? runtime.getURL(file) : file;
}

// Adds `flag` to picker entries ({ code, label, ... }) for dropdowns that show icons.
export function withFlags(options) {
  return options.map((option) => ({ ...option, flag: flagUrlFor(option.code) }));
}
