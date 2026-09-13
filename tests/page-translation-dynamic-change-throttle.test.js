import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPage, runContentScripts } from './helpers/load-content-script-in-jsdom.js';

const SCRIPTS = [
  'content/translation-namespace-and-ui-guards.js',
  'content/page-translation/dynamic-change-throttle.js',
];

// A clock the test drives, so the windows are exercised without waiting.
function setup(options = {}) {
  const dom = createPage('<body><p id="a">A</p><p id="b">B</p></body>');
  const pt = runContentScripts(dom, SCRIPTS).pageTranslation;
  const document = dom.window.document;
  let clock = 1000;
  const throttle = pt.createDynamicChangeThrottle({ now: () => clock, ...options });
  return { document, throttle, tick: (ms) => { clock += ms; }, at: () => clock };
}

test('a paragraph seen for the first time is translated', () => {
  const { document, throttle } = setup();
  assert.equal(throttle.verdict(document.getElementById('a'), 'Hello there'), 'translate');
});

test('the same text reported again is skipped, so a repaint costs nothing', () => {
  const { document, throttle, tick } = setup();
  const a = document.getElementById('a');
  assert.equal(throttle.verdict(a, 'Hello there'), 'translate');
  tick(5000);
  assert.equal(throttle.verdict(a, 'Hello there'), 'skip');
});

test('text that changes again inside the stable window is delayed, then translated once it settles', () => {
  const { document, throttle, tick } = setup({ stableWindowMs: 500 });
  const a = document.getElementById('a');
  assert.equal(throttle.verdict(a, 'First draft'), 'translate');

  tick(100);
  assert.equal(throttle.verdict(a, 'Second draft'), 'delay', 'still being rendered');
  tick(100);
  assert.equal(throttle.verdict(a, 'Third draft'), 'delay', 'each change restarts the window');

  tick(600);
  assert.equal(throttle.verdict(a, 'Final draft'), 'translate', 'settled long enough');
});

test('a paragraph that keeps changing is dropped once it passes the repeat cap', () => {
  const { document, throttle, tick } = setup({ stableWindowMs: 500, maxRepeats: 3 });
  const a = document.getElementById('a');

  for (let i = 0; i < 3; i += 1) {
    assert.equal(throttle.verdict(a, `updated ${i} seconds ago`), 'translate', `repeat ${i}`);
    tick(1000);
  }
  assert.equal(throttle.verdict(a, 'updated 3 seconds ago'), 'skip', 'treated as a ticker');
  tick(1000);
  assert.equal(throttle.verdict(a, 'updated 4 seconds ago'), 'skip', 'stays dropped');
});

test('the repeat cap is per element, so a ticker does not silence its neighbours', () => {
  const { document, throttle, tick } = setup({ stableWindowMs: 500, maxRepeats: 2 });
  const a = document.getElementById('a');
  const b = document.getElementById('b');

  throttle.verdict(a, 'tick 1');
  tick(1000);
  throttle.verdict(a, 'tick 2');
  tick(1000);
  assert.equal(throttle.verdict(a, 'tick 3'), 'skip');
  assert.equal(throttle.verdict(b, 'A real paragraph that just appeared'), 'translate');
});

test('the repeat cap runs for the life of the element, so a ticker never comes back', () => {
  // A rolling window would forgive the old repeats and let a one-second ticker
  // start again every window, forever. Immersive Translate counts for the life
  // of the paragraph, and so do we.
  const { document, throttle, tick } = setup({ stableWindowMs: 500, maxRepeats: 2 });
  const a = document.getElementById('a');

  throttle.verdict(a, 'updated 1 second ago');
  tick(1000);
  throttle.verdict(a, 'updated 2 seconds ago');
  tick(600000); // ten minutes later

  assert.equal(throttle.verdict(a, 'updated 600 seconds ago'), 'skip');
});

test('the fingerprint reads the page text and leaves our own translation out', () => {
  const dom = createPage('<body><p id="p">Original sentence.'
    + '<span class="ait-translation-block"><span class="ait-translation-text">Câu gốc.</span></span>'
    + '<span class="ait-translation-pending" data-ait-ignore=""></span></p></body>');
  const pt = runContentScripts(dom, SCRIPTS).pageTranslation;
  const p = dom.window.document.getElementById('p');

  assert.equal(pt.sourceFingerprint(p), 'Original sentence.');
});

test('an element reported again after we translated it compares equal', () => {
  const { document, throttle } = setup();
  const dom = createPage('<body><p id="p">Steady text</p></body>');
  const pt = runContentScripts(dom, SCRIPTS).pageTranslation;
  const p = dom.window.document.getElementById('p');
  void document;

  assert.equal(throttle.verdict(p, pt.sourceFingerprint(p)), 'translate');

  // The renderer inserts its block; nothing the page said has changed.
  const block = dom.window.document.createElement('span');
  block.className = 'ait-translation-block';
  block.textContent = 'Chữ ổn định';
  p.appendChild(block);

  assert.equal(throttle.verdict(p, pt.sourceFingerprint(p)), 'skip');
});
