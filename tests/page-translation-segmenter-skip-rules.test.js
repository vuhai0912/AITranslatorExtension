import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPage, runContentScripts, PAGE_TRANSLATION_SCRIPTS } from './helpers/load-content-script-in-jsdom.js';

const SCRIPTS = [...PAGE_TRANSLATION_SCRIPTS, 'content/page-translation/attribute-translator.js'];

function setup(html) {
  const dom = createPage(html);
  const pt = runContentScripts(dom, SCRIPTS).pageTranslation;
  return { document: dom.window.document, pt };
}

test('timestamps, reading times, single letters, icon fonts and short breadcrumbs are skipped', () => {
  const { document, pt } = setup('<body>'
    + '<p>Posted <time>3 hours ago</time> by staff</p>'
    + '<p>3 hours ago</p><p>5 MIN READ</p><p>A</p>'
    + '<span class="material-icons">home</span><i class="fa fa-star">star</i><span class="material-symbols-outlined">search</span>'
    + '<div class="breadcrumbs">Home / Docs</div>'
    + '<div class="breadcrumbs">Home / Documentation / Getting started / Installation on Linux</div>'
    + '<nav aria-label="Breadcrumb">Home / Docs</nav>'
    + '<p>Real sentence here.</p></body>');

  const texts = Array.from(pt.collectSegments(document.body), (s) => s.text); // out of the jsdom realm for deepEqual

  assert.deepEqual(texts, [
    'Posted <i1/> by staff',
    'Home / Documentation / Getting started / Installation on Linux',
    'Real sentence here.',
  ]);
});

test('collectSegments honours isSkippedElement for whole subtrees', () => {
  const { document, pt } = setup('<body><nav id="menu"><a href="/">Home</a><a href="/d">Docs</a></nav><p>Body text here.</p></body>');

  const texts = Array.from(pt.collectSegments(document.body, { isSkippedElement: (el) => el.id === 'menu' }), (s) => s.text);

  assert.deepEqual(texts, ['Body text here.']);
});

test('attribute segments skip elements inside a skipped region too', () => {
  const { document, pt } = setup('<body><nav id="menu"><img alt="Menu icon"><a href="/" title="Go home">Home</a></nav><img alt="Chart of results"><button data-ait-title title="Bản dịch của nhãn">Label</button></body>');

  const texts = Array.from(pt.collectAttributeSegments(document.body, { isSkippedElement: (el) => el.id === 'menu' }), (s) => s.text);

  assert.deepEqual(texts, ['Chart of results'], 'the tooltip title we attached ourselves is not sent back for translation');
});
