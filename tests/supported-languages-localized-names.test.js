import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localizedLanguageName, localizedLanguageOptions, SUPPORTED_LANGUAGES } from '../translator-extension/shared/supported-languages.js';

test('localizedLanguageName follows the interface language via Intl.DisplayNames', () => {
  assert.equal(localizedLanguageName('ja', 'en'), 'Japanese');
  assert.equal(localizedLanguageName('ja', 'vi'), 'Tiếng Nhật');
  assert.equal(localizedLanguageName('ko', 'vi'), 'Tiếng Hàn');
  assert.equal(localizedLanguageName('vi', 'vi'), 'Tiếng Việt');
  assert.equal(localizedLanguageName('zz', 'en'), 'zz', 'unknown codes fall back to the code');
});

test('localizedLanguageOptions keeps every code and pairs the localized name with the native one', () => {
  const en = localizedLanguageOptions('en');
  assert.equal(en.length, SUPPORTED_LANGUAGES.length);
  assert.deepEqual(en.map((l) => l.code), SUPPORTED_LANGUAGES.map((l) => l.code));
  assert.equal(en.find((l) => l.code === 'ja').label, 'Japanese (日本語)');
  assert.equal(en.find((l) => l.code === 'en').label, 'English');
  assert.equal(en.find((l) => l.code === 'vi').label, 'Vietnamese (Tiếng Việt)');
  assert.equal(en.find((l) => l.code === 'vi').shortLabel, 'Vietnamese');

  const vi = localizedLanguageOptions('vi');
  assert.equal(vi.find((l) => l.code === 'ja').label, 'Tiếng Nhật (日本語)');
  assert.equal(vi.find((l) => l.code === 'vi').label, 'Tiếng Việt');
  assert.ok(vi.find((l) => l.code === 'zh-TW').label.includes('繁體中文'), 'regional names keep the native script');
});
