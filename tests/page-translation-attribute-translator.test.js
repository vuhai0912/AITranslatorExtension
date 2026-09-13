import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPage, runContentScripts } from './helpers/load-content-script-in-jsdom.js';

const SCRIPTS = [
  'content/translation-namespace-and-ui-guards.js',
  'content/page-translation/page-translation-node-rules.js',
  'content/page-translation/attribute-translator.js',
];

const PAGE = `<body>
  <img id="logo" src="l.png" alt="Company logo">
  <img src="n.png" alt="12345">
  <input id="q" type="text" placeholder="Search docs">
  <input id="go" type="submit" value="Search now">
  <a id="lnk" href="/x" title="Open the guide" aria-label="Guide link">x</a>
  <pre><span title="Inside code">c</span></pre>
  <div id="ai-translation"><img alt="Our own icon"></div>
  <button id="b" aria-label="Close dialog">x</button>
</body>`;

test('collects translatable attributes outside skipped subtrees', () => {
  const dom = createPage(PAGE);
  const pt = runContentScripts(dom, SCRIPTS).pageTranslation;

  const segments = pt.collectAttributeSegments(dom.window.document.body);

  assert.deepEqual(Array.from(segments, (s) => [s.element.id, s.attribute, s.text]), [
    ['logo', 'alt', 'Company logo'],
    ['q', 'placeholder', 'Search docs'],
    ['go', 'value', 'Search now'],
    ['lnk', 'title', 'Open the guide'],
    ['lnk', 'aria-label', 'Guide link'],
    ['b', 'aria-label', 'Close dialog'],
  ]);
  assert.ok(segments.every((s, i) => s.id === `a${i + 1}`));
  assert.ok(segments.every((s) => s.anchor === s.element), 'anchored on their element for the viewport scheduler');
});

test('applier writes translations and restoreAll puts the originals back', () => {
  const dom = createPage(PAGE);
  const pt = runContentScripts(dom, SCRIPTS).pageTranslation;
  const document = dom.window.document;
  const [logo, search] = pt.collectAttributeSegments(document.body);
  const applier = pt.createAttributeApplier();

  applier.apply(logo, 'Logo công ty');
  applier.apply(search, 'Tìm tài liệu');

  assert.equal(document.getElementById('logo').getAttribute('alt'), 'Logo công ty');
  assert.equal(document.getElementById('q').getAttribute('placeholder'), 'Tìm tài liệu');
  assert.equal(applier.isApplied(document.getElementById('logo'), 'alt'), true);

  applier.restoreAll();

  assert.equal(document.getElementById('logo').getAttribute('alt'), 'Company logo');
  assert.equal(document.getElementById('q').getAttribute('placeholder'), 'Search docs');
  assert.equal(applier.isApplied(document.getElementById('logo'), 'alt'), false);
});

test('collect skips attributes already applied', () => {
  const dom = createPage(PAGE);
  const pt = runContentScripts(dom, SCRIPTS).pageTranslation;
  const document = dom.window.document;
  const applier = pt.createAttributeApplier();
  const [logo] = pt.collectAttributeSegments(document.body);
  applier.apply(logo, 'Logo công ty');

  const again = pt.collectAttributeSegments(document.body, { isApplied: applier.isApplied });

  assert.equal(again.some((s) => s.element.id === 'logo'), false);
});
