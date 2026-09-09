import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPage, runContentScripts, PAGE_TRANSLATION_SCRIPTS } from './helpers/load-content-script-in-jsdom.js';

function setup(html) {
  const dom = createPage(html);
  const pt = runContentScripts(dom, PAGE_TRANSLATION_SCRIPTS).pageTranslation;
  return { document: dom.window.document, pt };
}

// Array.from moves results out of the jsdom realm so deepEqual can compare them.
const ids = (elements) => Array.from(elements, (element) => element.id);
const chromeIds = ({ document, pt }) => ids(pt.findPageChromeElements(document));

const SITE = '<body><header id="header"><a href="/">Example Site</a><nav id="nav"><a href="/news">News</a><a href="/about">About us</a></nav></header>'
  + '<main><h1>Deploy guide title</h1><p>Paragraph one is long enough to be a real sentence in the article body.</p></main>'
  + '<footer id="footer"><p>Copyright 2026 Example Site. All rights reserved. 79 Example Street, Some City, Some Country.</p><a href="/privacy">Privacy</a></footer></body>';

test('the site header (with its nav) and the footer are chrome; the article is not', () => {
  const page = setup(SITE);

  assert.deepEqual(chromeIds(page), ['header', 'footer'], 'the nav inside the skipped header is not listed twice');
  const tracker = page.pt.createPageChromeTracker(page.document);
  const texts = Array.from(page.pt.collectSegments(page.document.body, { isSkippedElement: tracker.isRegion }), (s) => s.text);
  assert.deepEqual(texts, ['Deploy guide title', 'Paragraph one is long enough to be a real sentence in the article body.']);
  assert.equal(tracker.contains(page.document.querySelector('#nav a')), true);
  assert.equal(tracker.contains(page.document.querySelector('main p')), false);
});

test('a header that carries the article lede is content; the nav inside it is still chrome', () => {
  const page = setup('<body><header id="article-header"><h1>Title</h1><p>This introduction paragraph is clearly longer than a menu label and marks real content.</p><nav id="nav"><a href="/">Home</a></nav></header></body>');

  assert.deepEqual(chromeIds(page), ['nav']);
});

test('a header with more text than a menu can hold is content', () => {
  const links = Array.from({ length: 220 }, (_, i) => `<a href="/${i}">entry number ${i}</a>`).join(' ');
  const page = setup(`<body><header id="big">${links}</header></body>`);

  assert.deepEqual(chromeIds(page), []);
});

test('a CJK sentence inside a header marks it as content', () => {
  const short = setup('<body><header id="short"><a href="/">ホーム</a></header></body>');
  assert.deepEqual(chromeIds(short), ['short']);

  const long = setup('<body><header id="long"><a href="/">これは十分に長い日本語の文章です</a></header></body>');
  assert.deepEqual(chromeIds(long), []);
});

test('script text inside a header does not count as a paragraph', () => {
  const page = setup('<body><header id="header"><script>window.dataLayer = window.dataLayer || []; window.dataLayer.push({ event: "page_view", page: "home" });</script><a href="/">Home</a></header></body>');

  assert.deepEqual(chromeIds(page), ['header']);
});

test('every nav and the last footer are chrome whatever they contain', () => {
  const links = Array.from({ length: 220 }, (_, i) => `<a href="/${i}">entry number ${i}</a>`).join(' ');
  const page = setup(`<body><nav id="big">${links}</nav><nav id="toc"><a href="#a">Section A</a></nav>`
    + '<footer id="first"><p>Older footer</p></footer>'
    + '<footer id="last"><p>Our newsletter brings a weekly summary of everything that happened, straight to your inbox.</p></footer></body>');

  assert.deepEqual(chromeIds(page), ['big', 'toc', 'last']);
});

test('ARIA landmark roles count like the tags', () => {
  const page = setup('<body><div role="banner" id="banner"><a href="/">Logo</a></div><div role="navigation" id="menu"><a href="/a">A page</a></div><div role="contentinfo" id="info"><span>Made with care</span></div><p>Content paragraph that is long enough to count as content here.</p></body>');

  assert.deepEqual(chromeIds(page), ['banner', 'menu', 'info']);
});

test('a disabled tracker (the "translate the whole page" switch) treats nothing as chrome', () => {
  const page = setup(SITE);
  const tracker = page.pt.createPageChromeTracker(page.document, { enabled: false });

  assert.deepEqual(ids(tracker.regions()), []);
  assert.equal(tracker.contains(page.document.querySelector('#nav a')), false);
  const texts = Array.from(page.pt.collectSegments(page.document.body, { isSkippedElement: tracker.isRegion }), (s) => s.text).join(' | ');
  assert.ok(texts.includes('About us') && texts.includes('Privacy'), `menu and footer labels are collected: ${texts}`);
  tracker.noteElementsAdded([page.document.querySelector('header')]);
  assert.deepEqual(ids(tracker.regions()), [], 'stays off after DOM changes');
});

test('the tracker re-detects chrome after a header is replaced (SPA re-render)', () => {
  const { document, pt } = setup('<body><header id="old"><a href="/">Home</a></header><main><p>Body paragraph long enough to be real content on the page.</p></main></body>');
  const tracker = pt.createPageChromeTracker(document);
  const oldHeader = document.getElementById('old');
  assert.equal(tracker.isRegion(oldHeader), true);

  oldHeader.remove();
  const newHeader = document.createElement('header');
  newHeader.innerHTML = '<a href="/">Start</a>';
  document.body.prepend(newHeader);
  tracker.noteElementsAdded([newHeader]);

  assert.equal(tracker.isRegion(newHeader), true);
  assert.equal(tracker.contains(newHeader.firstChild), true);
  assert.equal(tracker.isRegion(oldHeader), false);
});
