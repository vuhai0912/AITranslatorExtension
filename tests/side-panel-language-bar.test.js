import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createLanguageBar } from '../translator-extension/sidepanel/side-panel-language-bar.js';

const MESSAGES = {
  'popup.autoDetect': 'Tự nhận',
  'popup.autoDetectWith': 'Tự nhận ({language})',
  'picker.search': 'Tìm ngôn ngữ...',
  'picker.noResults': 'Không có ngôn ngữ phù hợp',
};

function setup(options = {}) {
  const dom = new JSDOM('<!DOCTYPE html><body><div id="from"></div><button id="swap"></button><div id="to"></div></body>', { pretendToBeVisual: true });
  const document = dom.window.document;
  const events = { change: 0, swap: 0 };
  const translator = (key, params = {}) => (MESSAGES[key] || key).replace('{language}', params.language || '');
  const bar = createLanguageBar({
    sourceHost: document.getElementById('from'),
    targetHost: document.getElementById('to'),
    swapButton: document.getElementById('swap'),
    uiLang: 'vi',
    targetValue: 'vi',
    getT: () => translator,
    onChange: () => { events.change += 1; },
    onSwap: () => { events.swap += 1; },
    ...options,
  });
  const labelOf = (id) => document.querySelector(`#${id} .lang-dropdown-label`).textContent;
  return { dom, document, bar, events, labelOf };
}

test('starts on automatic detection with the swap disabled until a source language is known', () => {
  const { bar, document, labelOf } = setup();

  assert.equal(bar.isAuto(), true);
  assert.equal(bar.sourceCode(), null);
  assert.equal(document.getElementById('swap').disabled, true);
  assert.equal(labelOf('from'), 'Tự nhận');

  const fromFlag = document.querySelector('#from .lang-dropdown-trigger .lang-dropdown-flag');
  assert.equal(fromFlag.hidden, true, 'no flag before anything is detected');

  bar.setDetected('en');
  assert.equal(bar.sourceCode(), 'en');
  assert.equal(labelOf('from'), 'Tiếng Anh', 'the closed control names the detected language');
  assert.equal(fromFlag.hidden, false);
  assert.ok(fromFlag.getAttribute('src').endsWith('gb.svg'), 'and shows its flag');
  assert.ok(document.querySelector('#to .lang-dropdown-trigger .lang-dropdown-flag').getAttribute('src').endsWith('vn.svg'));
  assert.equal(document.getElementById('swap').disabled, false);

  bar.setDetected('vi');
  assert.equal(document.getElementById('swap').disabled, true, 'same language on both sides: nothing to swap');
});

test('swap exchanges the languages: the old target becomes an explicit source pick', () => {
  const { bar, document, events } = setup();
  bar.setDetected('en');

  document.getElementById('swap').click();

  assert.equal(bar.target.value, 'en');
  assert.equal(bar.source.value, 'vi');
  assert.equal(bar.isAuto(), false);
  assert.equal(bar.sourceCode(), 'vi', 'explicit pick wins over the detection');
  assert.equal(events.swap, 1);
  assert.equal(document.getElementById('swap').disabled, false);
});

test('a user pick survives detection and is restored from the draft', () => {
  const { bar } = setup({ sourceValue: 'fr' });
  bar.setDetected('en');

  assert.equal(bar.isAuto(), false);
  assert.equal(bar.sourceCode(), 'fr');
});

test('changing the interface language relabels both pickers', () => {
  const { bar, labelOf } = setup();
  bar.setDetected('en');

  bar.setUiLang('en');

  assert.equal(labelOf('from'), 'English');
  assert.equal(labelOf('to'), 'Vietnamese');
});
