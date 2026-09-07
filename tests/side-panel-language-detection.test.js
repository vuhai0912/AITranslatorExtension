import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickDetectedLanguage } from '../translator-extension/sidepanel/side-panel-language-detection.js';

const known = (code) => ['en', 'vi', 'fr'].includes(code);

test('picks the highest-percentage known language', () => {
  const result = pickDetectedLanguage(
    { isReliable: true, languages: [{ language: 'fr', percentage: 30 }, { language: 'en', percentage: 70 }] },
    known
  );
  assert.deepEqual(result, { code: 'en', percentage: 70, reliable: true });
});

test('skips "und" and unknown codes', () => {
  const result = pickDetectedLanguage(
    { isReliable: false, languages: [{ language: 'und', percentage: 60 }, { language: 'xx', percentage: 30 }, { language: 'vi', percentage: 10 }] },
    known
  );
  assert.deepEqual(result, { code: 'vi', percentage: 10, reliable: false });
});

test('returns null when nothing usable was detected', () => {
  assert.equal(pickDetectedLanguage({ isReliable: false, languages: [] }, known), null);
  assert.equal(pickDetectedLanguage(null, known), null);
  assert.equal(pickDetectedLanguage({ languages: [{ language: 'und', percentage: 100 }] }, known), null);
});

test('defaults to accepting every code when no isKnown filter is given', () => {
  const result = pickDetectedLanguage({ isReliable: true, languages: [{ language: 'xx', percentage: 100 }] });
  assert.equal(result.code, 'xx');
});
