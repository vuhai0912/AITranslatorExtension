import { DEFAULT_UI_LANGUAGE, normalizeUiLanguage } from './ui-languages.js';

// Message catalogs for the extension's own screens. Catalogs are plain JSON
// files (locales/<code>.json) fetched from the extension package; every
// language is merged over English so a missing key never shows up blank.
// `t(key, params)` replaces {name} tokens.

const cache = new Map();

function defaultCatalogUrl(code) {
  return chrome.runtime.getURL(`locales/${code}.json`);
}

async function fetchCatalog(code, { fetchImpl, catalogUrl }) {
  const response = await fetchImpl(catalogUrl(code));
  if (!response.ok) throw new Error(`Catalog ${code} failed: ${response.status}`);
  return response.json();
}

// Returns { code, messages } for a supported UI language (English merged in).
export async function loadCatalog(requested, { fetchImpl = globalThis.fetch, catalogUrl = defaultCatalogUrl } = {}) {
  const code = normalizeUiLanguage(requested);
  const key = code;
  if (cache.has(key)) return cache.get(key);
  const pending = (async () => {
    const base = await fetchCatalog(DEFAULT_UI_LANGUAGE, { fetchImpl, catalogUrl });
    if (code === DEFAULT_UI_LANGUAGE) return { code, messages: base };
    let overlay = {};
    try {
      overlay = await fetchCatalog(code, { fetchImpl, catalogUrl });
    } catch (_error) {
      overlay = {}; // no file for this language yet: English shows
    }
    return { code, messages: { ...base, ...overlay } };
  })();
  cache.set(key, pending);
  try {
    return await pending;
  } catch (error) {
    cache.delete(key);
    throw error;
  }
}

export function clearCatalogCache() {
  cache.clear();
}

// Builds t(key, params). Unknown keys return the key itself so a typo is
// visible instead of an empty label.
export function createTranslator(messages) {
  const t = (key, params = {}) => {
    const template = messages[key];
    if (typeof template !== 'string') return key;
    return template.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match));
  };
  t.has = (key) => typeof messages[key] === 'string';
  return t;
}

// Fills every element carrying data-i18n="key". With data-i18n-attr="title"
// the text goes into that attribute instead of the content.
export function applyTranslations(root, t) {
  for (const element of root.querySelectorAll('[data-i18n]')) {
    const text = t(element.getAttribute('data-i18n'));
    const attribute = element.getAttribute('data-i18n-attr');
    if (attribute) element.setAttribute(attribute, text);
    else element.textContent = text;
  }
}
