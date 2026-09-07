import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SUPPORTED_LANGUAGES,
  findLanguageByCode,
  languageDisplayLabel,
} from '../translator-extension/shared/supported-languages.js';

test('list keeps Vietnamese first and has no duplicate codes', () => {
  assert.equal(SUPPORTED_LANGUAGES[0].code, 'vi');
  const codes = SUPPORTED_LANGUAGES.map((l) => l.code);
  assert.equal(new Set(codes).size, codes.length);
  assert.ok(codes.length >= 50);
});

test('every entry has code, English name and display label', () => {
  for (const language of SUPPORTED_LANGUAGES) {
    assert.ok(language.code && language.name && language.label, JSON.stringify(language));
  }
});

test('findLanguageByCode is case-insensitive and exact for region codes', () => {
  assert.equal(findLanguageByCode('VI').code, 'vi');
  assert.equal(findLanguageByCode('zh-cn').code, 'zh-CN');
  assert.equal(findLanguageByCode('zh-TW').name, 'Traditional Chinese');
});

test('findLanguageByCode falls back to the base language for unknown regions', () => {
  assert.equal(findLanguageByCode('en-US').code, 'en');
  assert.equal(findLanguageByCode('pt-BR').code, 'pt');
});

test('findLanguageByCode maps legacy detector codes to the list codes', () => {
  assert.equal(findLanguageByCode('iw').code, 'he');
  assert.equal(findLanguageByCode('tl').code, 'fil');
});

test('findLanguageByCode returns null for unknown or empty input', () => {
  assert.equal(findLanguageByCode('xx'), null);
  assert.equal(findLanguageByCode(''), null);
  assert.equal(findLanguageByCode(undefined), null);
});

test('languageDisplayLabel returns the label, or the raw code when unknown', () => {
  assert.equal(languageDisplayLabel('vi'), 'Tiếng Việt');
  assert.equal(languageDisplayLabel('xx'), 'xx');
});
