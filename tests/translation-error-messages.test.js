import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { translationErrorMessage } from '../translator-extension/shared/translation-error-messages.js';
import { createTranslator } from '../translator-extension/shared/i18n.js';

const LOCALES_DIR = fileURLToPath(new URL('../translator-extension/locales/', import.meta.url));
const t = (code) => createTranslator(JSON.parse(readFileSync(`${LOCALES_DIR}${code}.json`, 'utf8')));
const vi = t('vi');
const en = t('en');

test('maps known codes to a message in the requested language', () => {
  assert.match(translationErrorMessage({ code: 'NETWORK_ERROR' }, vi), /máy chủ/i);
  assert.match(translationErrorMessage({ code: 'NETWORK_ERROR' }, en), /server/i);
});

test('rate limit messages include the retry delay in seconds', () => {
  assert.match(translationErrorMessage({ code: 'RATE_LIMITED', retryAfterSeconds: 42 }, vi), /42 giây/);
  assert.match(translationErrorMessage({ code: 'RATE_LIMITED', retryAfterSeconds: 42 }, en), /42 seconds/);
});

test('character budget messages round the delay up to minutes', () => {
  assert.match(translationErrorMessage({ code: 'CHARACTER_BUDGET_EXCEEDED', retryAfterSeconds: 61 }, vi), /2 phút/);
  assert.match(translationErrorMessage({ code: 'CHARACTER_BUDGET_EXCEEDED', retryAfterSeconds: 61 }, en), /2 minutes/);
});

test('missing delay falls back to a generic wording', () => {
  assert.match(translationErrorMessage({ code: 'RATE_LIMITED' }, vi), /sau/);
  assert.doesNotMatch(translationErrorMessage({ code: 'RATE_LIMITED' }, en), /\d+ seconds/);
});

test('both install token codes share one message and unknown codes are named', () => {
  assert.equal(translationErrorMessage({ code: 'INSTALL_TOKEN_MISSING' }, en), translationErrorMessage({ code: 'INSTALL_TOKEN_INVALID' }, en));
  assert.match(translationErrorMessage({ code: 'WEIRD' }, en), /WEIRD/);
  assert.match(translationErrorMessage(null, vi), /UNKNOWN/);
});
