import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SETTINGS_DEFAULTS, normalizeSettings, createSettingsStore } from '../translator-extension/shared/settings-store.js';

// Minimal stand-in for chrome.storage.sync + chrome.storage.onChanged.
function createFakeStorage(initial = {}) {
  let data = { ...initial };
  const listeners = [];
  const area = {
    get(keys, callback) {
      const wanted = Array.isArray(keys) ? keys : [keys];
      const out = {};
      for (const key of wanted) if (key in data) out[key] = data[key];
      callback(out);
    },
    set(items, callback) {
      const changes = {};
      for (const [key, value] of Object.entries(items)) {
        changes[key] = { oldValue: data[key], newValue: value };
        data[key] = value;
      }
      for (const listener of listeners) listener(changes, 'sync');
      if (callback) callback();
    },
  };
  const onChanged = {
    addListener: (listener) => listeners.push(listener),
    removeListener: (listener) => listeners.splice(listeners.indexOf(listener), 1),
  };
  return { area, onChanged, data: () => data };
}

test('normalizeSettings fills defaults and rejects invalid values', () => {
  assert.deepEqual(normalizeSettings({}), SETTINGS_DEFAULTS);
  const cleaned = normalizeSettings({
    uiTheme: 'sepia',
    uiLang: 'xx',
    targetLangCode: '',
    hoverTranslate: 'yes',
    blockedSites: ['a.com', 42, '', 'b.org'],
    pageTranslateMode: 'inline',
  });
  assert.deepEqual(cleaned, { ...SETTINGS_DEFAULTS, hoverTranslate: true, blockedSites: ['a.com', 'b.org'] });
  assert.equal(normalizeSettings({ uiTheme: 'dark', uiLang: 'en', pageTranslateMode: 'replace' }).uiTheme, 'dark');
  assert.equal(normalizeSettings({ uiLang: 'vi' }).uiLang, 'vi');
  assert.equal(normalizeSettings({ uiLang: 'pt_br' }).uiLang, 'pt-BR', 'any supported interface language is accepted, normalized');
  assert.equal(normalizeSettings({ pageTranslateMode: 'replace' }).pageTranslateMode, 'replace');
});

test('load merges stored values over the defaults', async () => {
  const fake = createFakeStorage({ uiTheme: 'dark', targetLangCode: 'ja', pageTargetLangCode: 'fr' });
  const store = createSettingsStore(fake);

  const settings = await store.load();

  assert.equal(settings.uiTheme, 'dark');
  assert.equal(settings.targetLangCode, 'ja');
  assert.equal(settings.uiLang, 'en', 'English is the default interface language');
  assert.equal('pageTargetLangCode' in settings, false, 'the old page-only language key is no longer part of the settings');
});

test('save writes only known keys, normalized', async () => {
  const fake = createFakeStorage();
  const store = createSettingsStore(fake);

  const written = await store.save({ targetLangCode: 'ja', uiLang: 'en', bogus: true });

  assert.deepEqual(written, { targetLangCode: 'ja', uiLang: 'en' });
  assert.deepEqual(fake.data(), { targetLangCode: 'ja', uiLang: 'en' });
});

test('targetLangCode must be one of the supported languages', () => {
  assert.equal(normalizeSettings({ targetLangCode: 'ja' }).targetLangCode, 'ja');
  assert.equal(normalizeSettings({ targetLangCode: ' ko ' }).targetLangCode, 'ko');
  assert.equal(normalizeSettings({ targetLangCode: 'xx-YY' }).targetLangCode, 'vi', 'unknown codes fall back to the default');
  assert.equal(normalizeSettings({ targetLangCode: 42 }).targetLangCode, 'vi');
});

test('setSiteBlocked adds and removes a hostname without duplicates', async () => {
  const fake = createFakeStorage({ blockedSites: ['a.com'] });
  const store = createSettingsStore(fake);

  assert.deepEqual(await store.setSiteBlocked('b.org', true), ['a.com', 'b.org']);
  assert.deepEqual(await store.setSiteBlocked('b.org', true), ['a.com', 'b.org']);
  assert.deepEqual(await store.setSiteBlocked('a.com', false), ['b.org']);
  assert.deepEqual(fake.data().blockedSites, ['b.org']);
});

test('onChange reports only changed settings, normalized, until unsubscribed', async () => {
  const fake = createFakeStorage();
  const store = createSettingsStore(fake);
  const seen = [];
  const unsubscribe = store.onChange((patch) => seen.push(patch));

  await store.save({ uiTheme: 'dark' });
  fake.area.set({ unrelated: 1, blockedSites: ['x.com', 7] });
  unsubscribe();
  await store.save({ uiLang: 'en' });

  assert.deepEqual(seen, [{ uiTheme: 'dark' }, { blockedSites: ['x.com'] }]);
});

test('the "also translate menus, header and footer" switch is off by default and stored as a boolean', () => {
  assert.equal(SETTINGS_DEFAULTS.pageTranslateChrome, false);
  assert.equal(normalizeSettings({ pageTranslateChrome: 'yes' }).pageTranslateChrome, true);
  assert.equal(normalizeSettings({ pageTranslateChrome: 0 }).pageTranslateChrome, false);
});
