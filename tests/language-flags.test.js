import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { SUPPORTED_LANGUAGES } from '../translator-extension/shared/supported-languages.js';
import { UI_LANGUAGES } from '../translator-extension/shared/ui-languages.js';
import { flagFileFor, flagUrlFor, withFlags } from '../translator-extension/shared/language-flags.js';
import { createLanguageDropdown } from '../translator-extension/shared/language-dropdown.js';

const EXTENSION_ROOT = new URL('../translator-extension/', import.meta.url);

test('every supported language except Hmong has a flag whose file ships with the extension', () => {
  const missing = SUPPORTED_LANGUAGES.filter((language) => language.code !== 'hmn' && !flagFileFor(language.code)).map((l) => l.code);
  assert.deepEqual(missing, []);
  assert.equal(flagFileFor('hmn'), null);

  const uiWithoutFlag = UI_LANGUAGES.filter((language) => !flagFileFor(language.code)).map((l) => l.code);
  assert.deepEqual(uiWithoutFlag, [], 'every interface language (options page) has a flag too');

  const absent = [...SUPPORTED_LANGUAGES, ...UI_LANGUAGES]
    .map((language) => flagFileFor(language.code))
    .filter(Boolean)
    .filter((file) => !existsSync(new URL(file, EXTENSION_ROOT)));
  assert.deepEqual(absent, [], 'flag files present under translator-extension/flags');
  assert.ok(existsSync(new URL('flags/LICENSE.txt', EXTENSION_ROOT)), 'flag-icons license shipped alongside');
});

test('flagUrlFor falls back to the package path outside Chrome', () => {
  assert.equal(flagUrlFor('vi'), 'flags/vn.svg');
  assert.equal(flagUrlFor('en'), 'flags/gb.svg');
  assert.equal(flagUrlFor('hmn'), null);
});

test('a dropdown with icons shows the flag of the selected entry and none for entries without one', () => {
  const dom = new JSDOM('<!DOCTYPE html><body><div id="host"></div></body>', { pretendToBeVisual: true });
  const host = dom.window.document.getElementById('host');
  const languages = withFlags([
    { code: 'auto', name: 'Auto detect', label: 'Tự nhận' },
    { code: 'vi', name: 'Vietnamese', label: 'Tiếng Việt' },
    { code: 'en', name: 'English', label: 'English' },
  ]);
  const dropdown = createLanguageDropdown(host, { languages, value: 'auto', strings: {}, icons: true });

  const triggerFlag = host.querySelector('.lang-dropdown-trigger .lang-dropdown-flag');
  assert.equal(triggerFlag.hidden, true, 'automatic detection has no flag');

  dropdown.value = 'en';
  assert.equal(triggerFlag.hidden, false);
  assert.equal(triggerFlag.getAttribute('src'), 'flags/gb.svg');
  assert.equal(host.querySelector('.lang-dropdown-label').textContent, 'English');

  const optionFlags = [...host.querySelectorAll('.lang-dropdown-option .lang-dropdown-flag')];
  assert.deepEqual(optionFlags.map((img) => img.getAttribute('src')), [null, 'flags/vn.svg', 'flags/gb.svg']);
  assert.equal(optionFlags[0].hidden, true);

  const plain = new JSDOM('<!DOCTYPE html><body><div id="host"></div></body>', { pretendToBeVisual: true });
  createLanguageDropdown(plain.window.document.getElementById('host'), { languages, value: 'en', strings: {} });
  assert.equal(plain.window.document.querySelector('.lang-dropdown-flag'), null, 'no images unless icons is on');
});
