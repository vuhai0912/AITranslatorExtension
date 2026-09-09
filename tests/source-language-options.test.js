import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AUTO_SOURCE, buildSourceLanguageOptions, effectiveSourceLanguage } from '../translator-extension/shared/source-language-options.js';
import { SUPPORTED_LANGUAGES } from '../translator-extension/shared/supported-languages.js';

const t = (key, params = {}) => ({
  'popup.autoDetect': 'Tự nhận',
  'popup.autoDetectWith': `Tự nhận (${params.language})`,
}[key] || key);

test('auto detection comes first and names the detected language in the interface language', () => {
  const options = buildSourceLanguageOptions({ uiLang: 'vi', detectedCode: 'en', t });
  assert.equal(options.length, SUPPORTED_LANGUAGES.length + 1);
  assert.deepEqual(options[0], { code: AUTO_SOURCE, name: 'Auto detect', label: 'Tự nhận (Tiếng Anh)', shortLabel: 'Tiếng Anh' });
  assert.equal(options[1].code, SUPPORTED_LANGUAGES[0].code);
});

test('without a detection the auto entry is a plain "auto" label', () => {
  const options = buildSourceLanguageOptions({ uiLang: 'vi', detectedCode: null, t });
  assert.deepEqual(options[0], { code: AUTO_SOURCE, name: 'Auto detect', label: 'Tự nhận', shortLabel: 'Tự nhận' });
  assert.equal(buildSourceLanguageOptions({ uiLang: 'vi', detectedCode: 'xx', t })[0].label, 'Tự nhận', 'unknown codes count as no detection');
});

test('with flags, every entry carries its flag and the auto entry borrows the detected one', () => {
  const detected = buildSourceLanguageOptions({ uiLang: 'vi', detectedCode: 'en', t, flags: true });
  assert.equal(detected[0].flag, 'flags/gb.svg');
  assert.equal(detected.find((o) => o.code === 'vi').flag, 'flags/vn.svg');

  const nothing = buildSourceLanguageOptions({ uiLang: 'vi', detectedCode: null, t, flags: true });
  assert.equal(nothing[0].flag, null);
  assert.equal('flag' in buildSourceLanguageOptions({ uiLang: 'vi', detectedCode: 'en', t })[0], false, 'no flags unless asked');
});

test('effectiveSourceLanguage prefers the user pick over the detection', () => {
  assert.equal(effectiveSourceLanguage('fr', 'en'), 'fr');
  assert.equal(effectiveSourceLanguage(AUTO_SOURCE, 'en'), 'en');
  assert.equal(effectiveSourceLanguage(AUTO_SOURCE, 'iw'), 'he', 'aliases resolve through the language list');
  assert.equal(effectiveSourceLanguage(AUTO_SOURCE, null), null);
  assert.equal(effectiveSourceLanguage(undefined, 'xx'), null);
});
