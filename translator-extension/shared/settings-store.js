import { findLanguageByCode } from './supported-languages.js';
import { DEFAULT_UI_LANGUAGE, normalizeUiLanguage } from './ui-languages.js';

// One place for every user setting kept in chrome.storage.sync: defaults,
// validation, writes and change notifications. Pages inject the storage
// area and the onChanged event so the module runs under node with a fake.
export const SETTINGS_DEFAULTS = Object.freeze({
  uiTheme: 'light',
  uiLang: DEFAULT_UI_LANGUAGE, // language of the extension's own screens (locales/*.json)
  targetLangCode: 'vi', // one target language for selection, hover, side panel and page translation
  hoverTranslate: false,
  blockedSites: [], // hostnames where hover lookup is off
  pageTranslateMode: 'bilingual',
  pageTranslateChrome: false, // also translate menus, header and footer (off: Immersive Translate's main-area behaviour)
});
export const SETTINGS_KEYS = Object.keys(SETTINGS_DEFAULTS);

const ALLOWED_VALUES = {
  uiTheme: ['light', 'dark'],
  pageTranslateMode: ['bilingual', 'replace'],
};

function normalizeValue(key, value) {
  if (key in ALLOWED_VALUES) return ALLOWED_VALUES[key].includes(value) ? value : SETTINGS_DEFAULTS[key];
  if (key === 'uiLang') return normalizeUiLanguage(value);
  if (key === 'hoverTranslate' || key === 'pageTranslateChrome') return Boolean(value);
  if (key === 'blockedSites') {
    if (!Array.isArray(value)) return [];
    return value.filter((site) => typeof site === 'string' && site.trim()).map((site) => site.trim());
  }
  if (key === 'targetLangCode') {
    const language = typeof value === 'string' ? findLanguageByCode(value.trim()) : null;
    return language ? language.code : SETTINGS_DEFAULTS.targetLangCode;
  }
  return value;
}

export function normalizeSettings(raw = {}) {
  const settings = {};
  for (const key of SETTINGS_KEYS) settings[key] = normalizeValue(key, raw[key]);
  return settings;
}

export function createSettingsStore({ area, onChanged }) {
  const read = (keys) => new Promise((resolve) => area.get(keys, (data) => resolve(data || {})));
  const write = (items) => new Promise((resolve) => area.set(items, () => resolve()));

  async function load() {
    return normalizeSettings(await read(SETTINGS_KEYS));
  }

  // Writes the known keys of `patch`, normalized.
  async function save(patch) {
    const items = {};
    for (const key of SETTINGS_KEYS) {
      if (!(key in patch)) continue;
      items[key] = normalizeValue(key, patch[key]);
    }
    if (Object.keys(items).length > 0) await write(items);
    return items;
  }

  async function setSiteBlocked(hostname, blocked) {
    const { blockedSites } = await load();
    const next = blocked
      ? blockedSites.includes(hostname) ? blockedSites : [...blockedSites, hostname]
      : blockedSites.filter((site) => site !== hostname);
    await write({ blockedSites: next });
    return next;
  }

  // Calls `listener(patch)` with only the settings that changed. Returns an unsubscribe function.
  function onChange(listener) {
    const handler = (changes, areaName) => {
      if (areaName !== 'sync') return;
      const patch = {};
      for (const key of SETTINGS_KEYS) {
        if (key in changes) patch[key] = normalizeValue(key, changes[key].newValue);
      }
      if (Object.keys(patch).length > 0) listener(patch);
    };
    onChanged.addListener(handler);
    return () => onChanged.removeListener(handler);
  }

  return { load, save, setSiteBlocked, onChange };
}

export function createChromeSettingsStore() {
  return createSettingsStore({ area: chrome.storage.sync, onChanged: chrome.storage.onChanged });
}
