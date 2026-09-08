import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPage, runContentScripts } from './helpers/load-content-script-in-jsdom.js';

const PAGE = `<body>
  <p id="orig">Original <b id="inner">text</b></p>
  <span class="ait-translation-block"><span id="in-block">Bản dịch</span></span>
  <div id="ai-translation"><div id="in-popup">popup</div></div>
  <div id="translate-icon"></div>
  <div id="hover-translate-tooltip"><span id="in-tooltip">x</span></div>
  <div id="ait-notice-toast">notice</div>
</body>`;

test('isWithinTranslationUI recognizes every piece of our own UI, including bilingual blocks', () => {
  const dom = createPage(PAGE);
  const ns = runContentScripts(dom, ['content/translation-namespace-and-ui-guards.js']);
  const $ = (id) => dom.window.document.getElementById(id);

  assert.equal(ns.isWithinTranslationUI($('in-block')), true);
  assert.equal(ns.isWithinTranslationUI($('in-popup')), true);
  assert.equal(ns.isWithinTranslationUI($('translate-icon')), true);
  assert.equal(ns.isWithinTranslationUI($('in-tooltip')), true);
  assert.equal(ns.isWithinTranslationUI($('ait-notice-toast')), true);
  assert.equal(ns.isWithinTranslationUI($('in-block').firstChild), true, 'text nodes resolve through their parent');
});

test('isWithinTranslationUI is false for page content and for missing nodes', () => {
  const dom = createPage(PAGE);
  const ns = runContentScripts(dom, ['content/translation-namespace-and-ui-guards.js']);
  const $ = (id) => dom.window.document.getElementById(id);

  assert.equal(ns.isWithinTranslationUI($('orig')), false);
  assert.equal(ns.isWithinTranslationUI($('inner').firstChild), false);
  assert.equal(ns.isWithinTranslationUI(null), false);
});
