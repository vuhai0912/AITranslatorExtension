import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { loadCatalog, createTranslator, applyTranslations, clearCatalogCache } from '../translator-extension/shared/i18n.js';
import { normalizeUiLanguage, isRtlUiLanguage, UI_LANGUAGES } from '../translator-extension/shared/ui-languages.js';

const LOCALES_DIR = fileURLToPath(new URL('../translator-extension/locales/', import.meta.url));
const catalogUrl = (code) => `${LOCALES_DIR}${code}.json`;
const fetchImpl = async (url) => ({
  ok: existsSync(url),
  status: existsSync(url) ? 200 : 404,
  json: async () => JSON.parse(readFileSync(url, 'utf8')),
});
const options = { fetchImpl, catalogUrl };

test('normalizeUiLanguage maps exact, regional and unknown tags', () => {
  assert.equal(normalizeUiLanguage('vi'), 'vi');
  assert.equal(normalizeUiLanguage('pt-BR'), 'pt-BR');
  assert.equal(normalizeUiLanguage('pt_br'), 'pt-BR');
  assert.equal(normalizeUiLanguage('fr-CA'), 'fr');
  assert.equal(normalizeUiLanguage('zh'), 'zh-CN');
  assert.equal(normalizeUiLanguage('xx'), 'en');
  assert.equal(normalizeUiLanguage(''), 'en');
  assert.equal(normalizeUiLanguage(undefined), 'en');
  assert.equal(isRtlUiLanguage('ar'), true);
  assert.equal(isRtlUiLanguage('vi'), false);
  assert.equal(UI_LANGUAGES.length, 21);
});

test('loadCatalog merges the requested language over English and falls back to English', async () => {
  clearCatalogCache();
  const vi = await loadCatalog('vi', options);
  assert.equal(vi.code, 'vi');
  assert.equal(vi.messages['popup.translate'], 'Dịch');

  const unknown = await loadCatalog('xx', options);
  assert.equal(unknown.code, 'en');
  assert.equal(unknown.messages['popup.translate'], 'Translate');

  const missingFile = await loadCatalog('fr', { fetchImpl, catalogUrl: (code) => (code === 'en' ? catalogUrl('en') : `${LOCALES_DIR}nope-${code}.json`) });
  assert.equal(missingFile.code, 'fr');
  assert.equal(missingFile.messages['popup.translate'], 'Translate', 'English text when the file is missing');
});

test('createTranslator fills placeholders and echoes unknown keys', () => {
  const t = createTranslator({ 'a.b': 'Translated {done}/{total} segments', plain: 'Hello' });
  assert.equal(t('a.b', { done: 3, total: 10 }), 'Translated 3/10 segments');
  assert.equal(t('a.b'), 'Translated {done}/{total} segments');
  assert.equal(t('plain'), 'Hello');
  assert.equal(t('missing.key'), 'missing.key');
  assert.equal(t.has('plain'), true);
  assert.equal(t.has('missing.key'), false);
});

test('applyTranslations writes text content or the named attribute', () => {
  const dom = new JSDOM('<body><h1 data-i18n="title"></h1><input data-i18n="hint" data-i18n-attr="placeholder"><p>keep</p></body>');
  const t = createTranslator({ title: 'Cài đặt', hint: 'Nhập văn bản' });

  applyTranslations(dom.window.document, t);

  assert.equal(dom.window.document.querySelector('h1').textContent, 'Cài đặt');
  assert.equal(dom.window.document.querySelector('input').placeholder, 'Nhập văn bản');
  assert.equal(dom.window.document.querySelector('p').textContent, 'keep');
});
