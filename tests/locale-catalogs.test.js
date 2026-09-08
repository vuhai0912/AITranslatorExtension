import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { UI_LANGUAGES } from '../translator-extension/shared/ui-languages.js';

// Every interface language ships a complete catalog: same keys as English,
// no blank strings, and the same {placeholders} so t() can fill them.
const LOCALES_DIR = fileURLToPath(new URL('../translator-extension/locales/', import.meta.url));
const read = (code) => JSON.parse(readFileSync(`${LOCALES_DIR}${code}.json`, 'utf8'));
const placeholders = (text) => (text.match(/\{\w+\}/g) || []).sort();

const en = read('en');

test('English catalog has no blank strings and unique, grouped keys', () => {
  const keys = Object.keys(en);
  assert.ok(keys.length >= 70);
  for (const key of keys) {
    assert.match(key, /^[a-z][A-Za-z]*\.[A-Za-z_]+$/, `key ${key} is group.name`);
    assert.ok(en[key].trim(), `${key} is blank`);
  }
});

for (const { code } of UI_LANGUAGES) {
  if (code === 'en') continue;
  test(`catalog ${code} matches the English key set and placeholders`, () => {
    assert.ok(existsSync(`${LOCALES_DIR}${code}.json`), `locales/${code}.json is missing`);
    const catalog = read(code);
    const missing = Object.keys(en).filter((key) => !(key in catalog));
    const extra = Object.keys(catalog).filter((key) => !(key in en));
    assert.deepEqual(missing, [], `missing keys in ${code}`);
    assert.deepEqual(extra, [], `unknown keys in ${code}`);
    for (const key of Object.keys(en)) {
      assert.ok(typeof catalog[key] === 'string' && catalog[key].trim(), `${code}: ${key} is blank`);
      assert.deepEqual(placeholders(catalog[key]), placeholders(en[key]), `${code}: ${key} placeholders differ`);
    }
  });
}
