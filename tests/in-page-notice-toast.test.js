import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPage, runContentScripts, PAGE_TRANSLATION_SCRIPTS } from './helpers/load-content-script-in-jsdom.js';

const SCRIPTS = ['content/translation-namespace-and-ui-guards.js', 'content/in-page-notice-toast.js'];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('shows a notice with the given text and hides it after the duration', async () => {
  const dom = createPage('<body><p>page</p></body>');
  const ns = runContentScripts(dom, SCRIPTS);
  const document = dom.window.document;

  ns.showInPageNotice('Bạn dịch hơi nhiều, thử lại sau 42 giây.', { durationMs: 40 });

  const toast = document.getElementById('ait-notice-toast');
  assert.ok(toast, 'toast element created');
  assert.equal(toast.textContent, 'Bạn dịch hơi nhiều, thử lại sau 42 giây.');
  assert.equal(toast.getAttribute('data-ait-ignore'), '');
  assert.equal(toast.getAttribute('translate'), 'no');
  assert.equal(toast.hidden, false);

  await wait(120);
  assert.equal(toast.hidden, true);
});

test('a second notice replaces the text and restarts the timer', async () => {
  const dom = createPage('<body></body>');
  const ns = runContentScripts(dom, SCRIPTS);
  const document = dom.window.document;

  ns.showInPageNotice('first', { durationMs: 40 });
  await wait(20);
  ns.showInPageNotice('second', { durationMs: 40 });
  await wait(30);

  const toast = document.getElementById('ait-notice-toast');
  assert.equal(document.querySelectorAll('#ait-notice-toast').length, 1);
  assert.equal(toast.textContent, 'second');
  assert.equal(toast.hidden, false);
});

test('the toast is ignored by the segmenter and by the own-UI guard', () => {
  const dom = createPage('<body><p>Real content here.</p></body>');
  const ns = runContentScripts(dom, [...PAGE_TRANSLATION_SCRIPTS, 'content/in-page-notice-toast.js']);
  const document = dom.window.document;

  ns.showInPageNotice('Không kết nối được máy chủ dịch.', { durationMs: 1000 });
  const segments = ns.pageTranslation.collectSegments(document.body);

  assert.deepEqual(Array.from(segments, (s) => s.text), ['Real content here.']);
  assert.equal(ns.isWithinTranslationUI(document.getElementById('ait-notice-toast')), true);
});
