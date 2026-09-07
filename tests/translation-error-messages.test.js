import { test } from 'node:test';
import assert from 'node:assert/strict';
import { translationErrorMessage } from '../translator-extension/shared/translation-error-messages.js';

test('network error has a Vietnamese and an English message', () => {
  assert.match(translationErrorMessage({ code: 'NETWORK_ERROR' }, 'vi'), /máy chủ/i);
  assert.match(translationErrorMessage({ code: 'NETWORK_ERROR' }, 'en'), /server/i);
});

test('rate limit message includes the retry delay in seconds', () => {
  assert.match(translationErrorMessage({ code: 'RATE_LIMITED', retryAfterSeconds: 42 }, 'vi'), /42 giây/);
  assert.match(translationErrorMessage({ code: 'RATE_LIMITED', retryAfterSeconds: 42 }, 'en'), /42 seconds/);
});

test('character budget message converts the delay to minutes, rounding up', () => {
  assert.match(translationErrorMessage({ code: 'CHARACTER_BUDGET_EXCEEDED', retryAfterSeconds: 61 }, 'vi'), /2 phút/);
  assert.match(translationErrorMessage({ code: 'CHARACTER_BUDGET_EXCEEDED', retryAfterSeconds: 61 }, 'en'), /2 minutes/);
});

test('missing retry delay falls back to a generic "later" wording', () => {
  assert.match(translationErrorMessage({ code: 'RATE_LIMITED' }, 'vi'), /sau/);
  assert.doesNotMatch(translationErrorMessage({ code: 'RATE_LIMITED' }, 'vi'), /undefined|NaN/);
});

test('unknown code falls back to a generic message that still shows the code', () => {
  assert.match(translationErrorMessage({ code: 'SOMETHING_ODD' }, 'vi'), /SOMETHING_ODD/);
  assert.match(translationErrorMessage({ code: 'SOMETHING_ODD' }, 'en'), /SOMETHING_ODD/);
});

test('clipboard failure has a message in both languages', () => {
  assert.match(translationErrorMessage({ code: 'CLIPBOARD_ERROR' }, 'vi'), /Ctrl\+C/);
  assert.match(translationErrorMessage({ code: 'CLIPBOARD_ERROR' }, 'en'), /Ctrl\+C/);
});

test('unknown UI language falls back to Vietnamese', () => {
  assert.equal(translationErrorMessage({ code: 'TEXT_TOO_LONG' }, 'xx'), translationErrorMessage({ code: 'TEXT_TOO_LONG' }, 'vi'));
});
