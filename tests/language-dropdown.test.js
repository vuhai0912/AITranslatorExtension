import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createLanguageDropdown } from '../translator-extension/shared/language-dropdown.js';

const LANGUAGES = [
  { code: 'vi', name: 'Vietnamese', label: 'Tiếng Việt' },
  { code: 'en', name: 'English', label: 'English' },
  { code: 'ja', name: 'Japanese', label: '日本語 (Japanese)' },
  { code: 'de', name: 'German', label: 'Deutsch (German)' },
];

function setup(options = {}) {
  const dom = new JSDOM('<!DOCTYPE html><body><div id="host"></div></body>', { pretendToBeVisual: true });
  const host = dom.window.document.getElementById('host');
  const changes = [];
  const dropdown = createLanguageDropdown(host, {
    languages: LANGUAGES,
    value: 'vi',
    strings: { search: 'Tìm ngôn ngữ', noResults: 'Không có kết quả' },
    onChange: (code) => changes.push(code),
    ...options,
  });
  const q = (selector) => host.querySelector(selector);
  const options$ = () => [...host.querySelectorAll('.lang-dropdown-option')].filter((li) => !li.hidden);
  const key = (target, k) => target.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  return { dom, host, dropdown, changes, q, options$, key };
}

test('renders the selected label and keeps the panel closed until the trigger is clicked', () => {
  const { q, dropdown } = setup();
  const trigger = q('.lang-dropdown-trigger');
  assert.equal(trigger.textContent.trim(), 'Tiếng Việt');
  assert.equal(trigger.getAttribute('aria-expanded'), 'false');
  assert.equal(q('.lang-dropdown-panel').hidden, true);
  assert.equal(dropdown.value, 'vi');

  trigger.click();

  assert.equal(q('.lang-dropdown-panel').hidden, false);
  assert.equal(trigger.getAttribute('aria-expanded'), 'true');
  assert.equal(q('.lang-dropdown-option[aria-selected="true"]').dataset.code, 'vi');
});

test('search filters by label, English name or code, ignoring diacritics and case', () => {
  const { q, options$, dom } = setup();
  q('.lang-dropdown-trigger').click();
  const search = q('.lang-dropdown-search');

  search.value = 'viet';
  search.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  assert.deepEqual(options$().map((li) => li.dataset.code), ['vi']);

  search.value = 'JAPAN';
  search.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  assert.deepEqual(options$().map((li) => li.dataset.code), ['ja']);

  search.value = 'zz';
  search.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  assert.deepEqual(options$(), []);
  assert.equal(q('.lang-dropdown-empty').hidden, false);
});

test('clicking an option selects it, notifies once and closes the panel', () => {
  const { q, dropdown, changes } = setup();
  q('.lang-dropdown-trigger').click();

  q('.lang-dropdown-option[data-code="de"]').click();

  assert.equal(dropdown.value, 'de');
  assert.deepEqual(changes, ['de']);
  assert.equal(q('.lang-dropdown-panel').hidden, true);
  assert.equal(q('.lang-dropdown-trigger').textContent.trim(), 'Deutsch (German)');
});

test('keyboard: arrows move the highlight, Enter selects, Escape closes', () => {
  const { q, dropdown, changes, key } = setup();
  const trigger = q('.lang-dropdown-trigger');
  key(trigger, 'ArrowDown');
  assert.equal(q('.lang-dropdown-panel').hidden, false, 'ArrowDown on the trigger opens the panel');
  const search = q('.lang-dropdown-search');

  key(search, 'ArrowDown');
  key(search, 'ArrowDown');
  assert.equal(q('.lang-dropdown-option.is-active').dataset.code, 'ja', 'highlight moved two below the selected one');
  key(search, 'Enter');
  assert.equal(dropdown.value, 'ja');
  assert.deepEqual(changes, ['ja']);
  assert.equal(q('.lang-dropdown-panel').hidden, true);

  trigger.click();
  key(search, 'Escape');
  assert.equal(q('.lang-dropdown-panel').hidden, true);
  assert.equal(dropdown.value, 'ja', 'Escape keeps the value');
});

test('setting value programmatically updates the label without notifying', () => {
  const { q, dropdown, changes } = setup();

  dropdown.value = 'en';

  assert.equal(q('.lang-dropdown-trigger').textContent.trim(), 'English');
  assert.deepEqual(changes, []);
  dropdown.value = 'xx';
  assert.equal(dropdown.value, 'en', 'unknown codes are ignored');
});

test('setStrings relabels the search box for a new interface language', () => {
  const { q, dropdown } = setup();
  dropdown.setStrings({ search: 'Search languages', noResults: 'No matches' });
  assert.equal(q('.lang-dropdown-search').placeholder, 'Search languages');
  assert.equal(q('.lang-dropdown-empty').textContent, 'No matches');
});

test('the closed control shows shortLabel when a language provides one', () => {
  const { q } = setup({ languages: LANGUAGES.map((l) => ({ ...l, shortLabel: l.name })) });
  assert.equal(q('.lang-dropdown-trigger').textContent.trim(), 'Vietnamese');
  assert.equal(q('.lang-dropdown-option[data-code="vi"]').textContent.trim(), 'Tiếng Việt', 'the list keeps the full label');
});

test('setLanguages relabels the options and the trigger without changing the value', () => {
  const { q, dropdown, changes } = setup();
  dropdown.setLanguages(LANGUAGES.map((l) => ({ ...l, label: `${l.name}!` })));

  assert.equal(q('.lang-dropdown-trigger').textContent.trim(), 'Vietnamese!');
  assert.equal(q('.lang-dropdown-option[data-code="ja"]').textContent.trim(), 'Japanese!');
  assert.equal(dropdown.value, 'vi');
  assert.deepEqual(changes, []);
});

test('opening scrolls the selected option into view only once the panel is visible', () => {
  const { dom, q } = setup({ value: 'de' });
  const seen = [];
  dom.window.Element.prototype.scrollIntoView = function scrollIntoView() {
    seen.push({ code: this.dataset.code, hidden: q('.lang-dropdown-panel').hidden });
  };

  q('.lang-dropdown-trigger').click();

  assert.deepEqual(seen, [{ code: 'de', hidden: false }]);
  assert.equal(q('.lang-dropdown-option.is-active').dataset.code, 'de');
});

test('exposes combobox and listbox semantics for assistive technology', () => {
  const { q, key, host } = setup({ labelledBy: 'toCaption' });
  const trigger = q('.lang-dropdown-trigger');
  const search = q('.lang-dropdown-search');
  const list = q('.lang-dropdown-list');
  assert.equal(trigger.getAttribute('aria-labelledby'), `toCaption ${trigger.id}`);
  assert.equal(list.getAttribute('aria-labelledby'), 'toCaption');
  assert.equal(search.getAttribute('role'), 'combobox');
  assert.equal(search.getAttribute('aria-controls'), list.id);
  assert.ok(host.id === '' ? list.id.startsWith('lang-dropdown-') : list.id.startsWith(host.id));

  trigger.click();
  assert.equal(search.getAttribute('aria-activedescendant'), q('.lang-dropdown-option[data-code="vi"]').id);
  key(search, 'ArrowDown');
  assert.equal(search.getAttribute('aria-activedescendant'), q('.lang-dropdown-option[data-code="en"]').id);
});
