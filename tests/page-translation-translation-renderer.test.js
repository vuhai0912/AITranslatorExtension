import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPage, runContentScripts, PAGE_TRANSLATION_SCRIPTS } from './helpers/load-content-script-in-jsdom.js';

const SCRIPTS = [...PAGE_TRANSLATION_SCRIPTS, 'content/page-translation/translation-renderer.js'];

function setup(html) {
  const dom = createPage(html);
  const pt = runContentScripts(dom, SCRIPTS).pageTranslation;
  const document = dom.window.document;
  const segments = pt.collectSegments(document.body);
  return { dom, document, pt, segments };
}

const PAGE = '<body><p id="p">Run <code>pnpm install</code> on the <a href="/x">server</a> first.</p><div id="d">Loose text <p>Inner</p> tail text</div></body>';

test('bilingual mode inserts a translation block after the segment inside its container', () => {
  const { document, pt, segments } = setup(PAGE);
  const renderer = pt.createTranslationRenderer({ mode: 'bilingual' });
  const [run] = segments;

  renderer.render(run, { text: 'Chạy <i1/> trên <i2>máy chủ</i2> trước.', source: 'ai' });

  const p = document.getElementById('p');
  const block = p.querySelector('.ait-translation-block');
  assert.ok(block, 'block inserted');
  assert.equal(block.parentNode, p);
  assert.equal(p.lastChild, block);
  assert.equal(block.dataset.aitSource, 'ai');
  assert.equal(block.textContent, 'Chạy pnpm install trên máy chủ trước.');
  assert.equal(block.querySelector('a').getAttribute('href'), '/x');
  assert.ok(p.textContent.startsWith('Run pnpm install on the server first.'), 'original kept');
  assert.equal(renderer.isTranslatedNode(p.firstChild), true);
  assert.equal(renderer.translatedCount(), 1);
});

test('bilingual mode renders loose runs right after the run, not at the end of the container', () => {
  const { document, pt, segments } = setup(PAGE);
  const renderer = pt.createTranslationRenderer({ mode: 'bilingual' });
  const loose = segments.find((s) => s.text === 'Loose text');

  renderer.render(loose, { text: 'Văn bản rời', source: 'ai' });

  const d = document.getElementById('d');
  const block = d.querySelector('.ait-translation-block');
  assert.equal(block.previousSibling, loose.nodes[loose.nodes.length - 1]);
  assert.equal(block.nextSibling.tagName, 'P');
});

test('inline containers stay on the line only inside a sentence; a long lone inline element gets a block below it', () => {
  const html = '<body><p id="p">Paragraph text long enough to be a block</p><div><a id="lone" href="/x">Only link text long enough to be a block</a></div>'
    + '<p><b><i id="nested">Bold heading long enough to be a block</i></b></p>'
    + '<p>Intro words here <span id="s">A long span text that exceeds the limit set for the test so it becomes its own container.</span> tail words</p></body>';
  const dom = createPage(html);
  const pt = runContentScripts(dom, SCRIPTS).pageTranslation;
  const document = dom.window.document;
  const segments = pt.collectSegments(document.body, { maxSegmentChars: 40 });
  const renderer = pt.createTranslationRenderer({ mode: 'bilingual' });
  for (const segment of segments) renderer.render(segment, { text: `T ${segment.text}`, source: 'ai' });

  const inline = (selector) => document.querySelector(selector).hasAttribute('data-ait-inline');
  assert.equal(inline('#p > .ait-translation-block'), false, 'block container');
  assert.equal(inline('#lone > .ait-translation-block'), false, 'lone link: block below it');
  assert.equal(inline('#nested > .ait-translation-block'), false, 'lone nested inline chain: block below it');
  const inSentence = document.querySelectorAll('#s > .ait-translation-block');
  assert.ok(inSentence.length >= 1, 'oversized span became its own container');
  for (const block of inSentence) assert.equal(block.hasAttribute('data-ait-inline'), true, 'span inside a sentence stays on the line');
});

test('a link laid out as a block (headline) gets a block translation, not an inline one', () => {
  const { document, pt, segments } = setup('<body><h2><a id="h" style="display: block" href="/x">Headline text long enough to count as a headline</a></h2></body>');
  const renderer = pt.createTranslationRenderer({ mode: 'bilingual' });
  renderer.render(segments[0], { text: 'Tiêu đề đủ dài để tính là một tiêu đề thật', source: 'ai' });

  const block = document.querySelector('#h > .ait-translation-block');
  assert.ok(block);
  assert.equal(block.hasAttribute('data-ait-inline'), false);
});

test('short labels in a flex menu keep their line as inline boxes; longer text in the same menu gets a block below', () => {
  const long = 'A rather long description sentence that clearly is not a menu label at all.';
  const { document, pt, segments } = setup(`<body><div style="display: flex"><a id="short" href="/a">Economy</a><div id="long">${long}</div></div></body>`);
  const renderer = pt.createTranslationRenderer({ mode: 'bilingual' });
  for (const segment of segments) renderer.render(segment, { text: `T ${segment.text}`, source: 'ai' });

  const short = document.getElementById('short');
  const shortBlock = short.querySelector('.ait-translation-block');
  assert.ok(shortBlock, 'the label keeps its original and gets a translation box');
  assert.equal(shortBlock.hasAttribute('data-ait-inline'), true);
  assert.equal(short.textContent, 'EconomyT Economy');
  const longBlock = document.querySelector('#long > .ait-translation-block');
  assert.ok(longBlock, 'longer text keeps its own bilingual line');
  assert.equal(longBlock.hasAttribute('data-ait-inline'), false);

  renderer.restoreAll();
  assert.equal(short.textContent, 'Economy');
  assert.equal(document.querySelector('.ait-translation-block'), null);
});

// jsdom has no layout: a fixed 50px tab strip whose content "wraps" (scrollHeight
// 70) once the text inside exceeds a length budget.
function fixedHeightTabStrip(html, maxChars) {
  const { document, pt, segments } = setup(html);
  const tabs = document.getElementById('tabs');
  Object.defineProperty(tabs, 'clientHeight', { get: () => 50 });
  Object.defineProperty(tabs, 'scrollHeight', { get: () => (tabs.textContent.length > maxChars ? 70 : 50) });
  return { document, pt, segments };
}

const TABS = '<body><ul id="tabs" style="display: flex"><li><button id="latest">Latest</button></li><li><button id="most">Most read</button></li></ul></body>';

test('a label whose inline box overflows its fixed-height flex row is swapped in place instead, and restored', () => {
  const { document, pt, segments } = fixedHeightTabStrip(TABS, 30);
  const renderer = pt.createTranslationRenderer({ mode: 'bilingual' });
  const translations = { Latest: 'Mới nhất', 'Most read': 'Đọc nhiều' };
  for (const segment of segments) renderer.render(segment, { text: translations[segment.text], source: 'ai' });

  assert.equal(document.getElementById('latest').textContent, 'LatestMới nhất', 'first tab still fits: inline box');
  assert.equal(document.getElementById('most').textContent, 'Đọc nhiều', 'second tab would overflow the strip: swapped in place');
  assert.equal(document.querySelectorAll('.ait-translation-block').length, 1);

  renderer.restoreAll();
  assert.equal(document.getElementById('latest').textContent, 'Latest');
  assert.equal(document.getElementById('most').textContent, 'Most read');
});

test('when even the label alone overflows the strip, the original is left untouched', () => {
  const { document, pt, segments } = fixedHeightTabStrip(TABS, 30);
  const renderer = pt.createTranslationRenderer({ mode: 'bilingual' });
  const translations = { Latest: 'Mới nhất', 'Most read': 'Những bài được đọc nhiều nhất' };
  for (const segment of segments) renderer.render(segment, { text: translations[segment.text], source: 'ai' });

  assert.equal(document.getElementById('latest').textContent, 'LatestMới nhất');
  assert.equal(document.getElementById('most').textContent, 'Most read', 'no room: original kept');
  assert.equal(document.getElementById('most').getAttribute('title'), 'Những bài được đọc nhiều nhất', 'translation offered as a tooltip');
  assert.equal(document.getElementById('most').hasAttribute('data-ait-title'), true);
  assert.equal(renderer.translatedCount(), 2, 'still counted as handled');

  renderer.restoreAll();
  assert.equal(document.getElementById('tabs').textContent, 'LatestMost read');
  assert.equal(document.getElementById('most').hasAttribute('title'), false, 'tooltip removed with the translation');
});

test('an element that already has a title keeps it when the label does not fit', () => {
  // Budget above the original 15 characters, below anything with a translation added.
  const { document, pt, segments } = fixedHeightTabStrip('<body><ul id="tabs" style="display: flex"><li><button id="latest" title="Show the latest stories">Latest</button></li><li><button id="most">Most read</button></li></ul></body>', 20);
  const renderer = pt.createTranslationRenderer({ mode: 'bilingual' });
  renderer.renderBatch(segments.map((segment) => ({ segment, translation: { text: `Bản dịch dài cho ${segment.text}`, source: 'ai' } })));

  assert.equal(document.getElementById('latest').getAttribute('title'), 'Show the latest stories');
  assert.equal(document.getElementById('most').getAttribute('title'), 'Bản dịch dài cho Most read');
});

test('renderBatch measures once for the whole batch: every label in a spilling strip is swapped, or every original kept', () => {
  const fits = fixedHeightTabStrip(TABS, 30);
  let renderer = fits.pt.createTranslationRenderer({ mode: 'bilingual' });
  let translations = { Latest: 'Mới nhất', 'Most read': 'Đọc nhiều' };
  renderer.renderBatch(fits.segments.map((segment) => ({ segment, translation: { text: translations[segment.text], source: 'ai' } })));
  assert.equal(fits.document.getElementById('tabs').textContent, 'Mới nhấtĐọc nhiều', 'both swapped in place');
  assert.equal(fits.document.querySelector('.ait-translation-block'), null);
  renderer.restoreAll();
  assert.equal(fits.document.getElementById('tabs').textContent, 'LatestMost read');

  const tooLong = fixedHeightTabStrip(TABS, 30);
  renderer = tooLong.pt.createTranslationRenderer({ mode: 'bilingual' });
  translations = { Latest: 'Mới nhất', 'Most read': 'Những bài được đọc nhiều nhất' };
  renderer.renderBatch(tooLong.segments.map((segment) => ({ segment, translation: { text: translations[segment.text], source: 'ai' } })));
  assert.equal(tooLong.document.getElementById('tabs').textContent, 'LatestMost read', 'no room even for the labels alone: originals kept');
  assert.equal(tooLong.document.getElementById('latest').getAttribute('title'), 'Mới nhất', 'each kept original gets its tooltip');
  assert.equal(renderer.translatedCount(), 2);
});

test('a block that spills a fixed-height banner three levels up (through a shadow root) is swapped in place', () => {
  const { document, pt } = setup('<body><div id="banner"></div><p id="after">Content paragraph after the banner that is long enough.</p></body>');
  const banner = document.getElementById('banner');
  const host = document.createElement('promo-slot');
  banner.appendChild(host);
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = '<div class="inner"><p id="copy">Learn frontend, backend, and AI from our course partner today.</p></div>';
  Object.defineProperty(banner, 'clientHeight', { get: () => 90 });
  Object.defineProperty(banner, 'scrollHeight', { get: () => (shadow.querySelector('.ait-translation-block') ? 130 : 90) });
  const segments = pt.collectSegments(document.body);
  const renderer = pt.createTranslationRenderer({ mode: 'bilingual' });
  renderer.renderBatch(segments.map((segment) => ({ segment, translation: { text: `T ${segment.text}`, source: 'ai' } })));

  assert.equal(shadow.getElementById('copy').textContent, 'T Learn frontend, backend, and AI from our course partner today.', 'swapped in place inside the shadow root');
  assert.equal(shadow.querySelector('.ait-translation-block'), null);
  assert.ok(document.querySelector('#after > .ait-translation-block'), 'the paragraph outside the banner keeps its block');
});

test('a section that a tall float overflows is not mistaken for a fixed-height box', () => {
  // Numbers measured on the English Wikipedia article "Green tea": the infobox
  // floats out of its section, so scrollHeight stays above clientHeight before
  // and after. The section did make room for the translations (its own height
  // grew), so nothing spilled.
  const { document, pt, segments } = setup('<body><section id="section"><p id="lede">Green tea is a type of tea made from the leaves and buds of Camellia sinensis.</p></section></body>');
  const section = document.getElementById('section');
  const translated = () => Boolean(section.querySelector('.ait-translation-block'));
  Object.defineProperty(section, 'clientHeight', { get: () => (translated() ? 457 : 288) });
  Object.defineProperty(section, 'scrollHeight', { get: () => (translated() ? 840 : 730) });
  const renderer = pt.createTranslationRenderer({ mode: 'bilingual' });
  renderer.renderBatch(segments.map((segment) => ({ segment, translation: { text: 'Trà xanh là một loại trà làm từ lá và chồi của Camellia sinensis.', source: 'ai' } })));

  assert.ok(document.querySelector('#lede > .ait-translation-block'), 'the block survives the float overhang');
  assert.equal(document.getElementById('lede').hasAttribute('data-ait-title'), false, 'no tooltip fallback');
});

test('a row that grows with its content (auto height) keeps the inline boxes', () => {
  const { document, pt, segments } = setup(TABS);
  const tabs = document.getElementById('tabs');
  Object.defineProperty(tabs, 'clientHeight', { get: () => tabs.scrollHeight });
  Object.defineProperty(tabs, 'scrollHeight', { get: () => (tabs.textContent.length > 20 ? 70 : 50) });
  const renderer = pt.createTranslationRenderer({ mode: 'bilingual' });
  for (const segment of segments) renderer.render(segment, { text: `T ${segment.text}`, source: 'ai' });

  assert.equal(document.querySelectorAll('.ait-translation-block[data-ait-inline]').length, 2);
});

test('short texts render inline even in a paragraph; text directly inside a flex container renders inline even when long', () => {
  const { document, pt, segments } = setup('<body><p id="p">Save changes</p><div id="flex" style="display: flex">A rather long sentence that lives directly inside a flex container element.</div><h2 id="h">Four words are short</h2><h2 id="h5">Five words are not short</h2></body>');
  const renderer = pt.createTranslationRenderer({ mode: 'bilingual' });
  for (const segment of segments) renderer.render(segment, { text: `T ${segment.text}`, source: 'ai' });

  const inline = (selector) => document.querySelector(selector).hasAttribute('data-ait-inline');
  assert.equal(inline('#p > .ait-translation-block'), true, 'at most 24 characters and 4 words');
  assert.equal(inline('#flex > .ait-translation-block'), true, 'a block would become a flex item beside the text');
  assert.equal(inline('#h > .ait-translation-block'), true);
  assert.equal(inline('#h5 > .ait-translation-block'), false, 'five words');
});

test('placeholder mismatch falls back to plain text without tags', () => {
  const { document, pt, segments } = setup(PAGE);
  const renderer = pt.createTranslationRenderer({ mode: 'bilingual' });

  renderer.render(segments[0], { text: 'Chạy <i1/> trên máy chủ trước <i9>x</i9>.', source: 'ai' });

  const block = document.querySelector('.ait-translation-block');
  assert.equal(block.textContent, 'Chạy  trên máy chủ trước x.');
  assert.equal(block.querySelector('code'), null);
});

test('skipped segments render nothing but are marked translated', () => {
  const { document, pt, segments } = setup(PAGE);
  const renderer = pt.createTranslationRenderer({ mode: 'bilingual' });

  renderer.render(segments[0], { text: segments[0].text, source: 'ai', skipped: true });

  assert.equal(document.querySelector('.ait-translation-block'), null);
  assert.equal(renderer.isTranslatedNode(document.getElementById('p').firstChild), true);
});

test('fallback translations are marked so they can be styled differently', () => {
  const { document, pt, segments } = setup(PAGE);
  const renderer = pt.createTranslationRenderer({ mode: 'bilingual' });

  renderer.render(segments[0], { text: 'Chạy <i1/> trên <i2>máy chủ</i2> trước.', source: 'google-fallback' });

  assert.equal(document.querySelector('.ait-translation-block').dataset.aitSource, 'google-fallback');
});

test('restoreAll removes every bilingual block and forgets translated nodes', () => {
  const { document, pt, segments } = setup(PAGE);
  const renderer = pt.createTranslationRenderer({ mode: 'bilingual' });
  for (const segment of segments) renderer.render(segment, { text: `T ${segment.text}`, source: 'ai' });
  assert.equal(document.querySelectorAll('.ait-translation-block').length, segments.length);

  renderer.restoreAll();

  assert.equal(document.querySelectorAll('.ait-translation-block').length, 0);
  assert.equal(renderer.isTranslatedNode(document.getElementById('p').firstChild), false);
  assert.equal(renderer.translatedCount(), 0);
});

test('replace mode swaps the run for the translation and restoreAll brings the original back', () => {
  const { document, pt, segments } = setup(PAGE);
  const renderer = pt.createTranslationRenderer({ mode: 'replace' });
  const p = document.getElementById('p');
  const originalHtml = p.innerHTML;
  const originalCode = p.querySelector('code');

  renderer.render(segments[0], { text: 'Chạy <i1/> trên <i2>máy chủ</i2> trước.', source: 'ai' });

  assert.equal(p.textContent, 'Chạy pnpm install trên máy chủ trước.');
  assert.equal(p.querySelector('a').textContent, 'máy chủ');
  assert.notEqual(p.querySelector('code'), originalCode); // clone used, original kept for restore
  assert.equal(originalCode.isConnected, false);
  assert.ok(renderer.isTranslatedNode(p.firstChild), 'inserted nodes count as translated so rescans skip them');
  assert.ok(renderer.isTranslatedNode(p.querySelector('a').firstChild), 'text inside cloned inline elements is marked too');

  renderer.restoreAll();

  assert.equal(p.innerHTML, originalHtml);
  assert.equal(p.querySelector('code'), originalCode);
});

test('replace mode keeps surrounding blocks when swapping a loose run', () => {
  const { document, pt, segments } = setup(PAGE);
  const renderer = pt.createTranslationRenderer({ mode: 'replace' });
  const loose = segments.find((s) => s.text === 'Loose text');

  renderer.render(loose, { text: 'Văn bản rời', source: 'ai' });

  const d = document.getElementById('d');
  assert.equal(d.firstChild.textContent.trim(), 'Văn bản rời');
  assert.equal(d.querySelector('p').textContent, 'Inner');
  assert.ok(d.textContent.includes('tail text'));
});

test('the translated text sits in an inner tinted box inside the block', () => {
  const { document, pt, segments } = setup(PAGE);
  const renderer = pt.createTranslationRenderer({ mode: 'bilingual' });

  renderer.render(segments[0], { text: 'Chạy <i1/> trên <i2>máy chủ</i2> trước.', source: 'ai' });

  const block = document.querySelector('.ait-translation-block');
  assert.equal(block.children.length, 1);
  assert.equal(block.firstChild.className, 'ait-translation-text');
  assert.equal(block.firstChild.textContent, 'Chạy pnpm install trên máy chủ trước.');
});

test('markPending shows a spinner after the run until the segment renders', () => {
  const { document, pt, segments } = setup(PAGE);
  const renderer = pt.createTranslationRenderer({ mode: 'bilingual' });
  const [run] = segments;

  renderer.markPending([run]);

  const p = document.getElementById('p');
  const spinner = p.querySelector('.ait-translation-pending');
  assert.ok(spinner, 'spinner inserted');
  assert.equal(spinner.previousSibling, run.nodes[run.nodes.length - 1]);
  assert.equal(spinner.getAttribute('data-ait-ignore'), '');
  assert.equal(spinner.getAttribute('aria-hidden'), 'true');
  assert.equal(renderer.pendingCount(), 1);
  renderer.markPending([run]);
  assert.equal(p.querySelectorAll('.ait-translation-pending').length, 1, 'no duplicate spinner');

  renderer.render(run, { text: 'Chạy <i1/> trên <i2>máy chủ</i2> trước.', source: 'ai' });

  assert.equal(p.querySelector('.ait-translation-pending'), null);
  assert.equal(p.lastChild.className, 'ait-translation-block', 'the block takes the place of the spinner');
  assert.equal(renderer.pendingCount(), 0);
});

test('clearPending and restoreAll remove spinners of segments that never rendered', () => {
  const { document, pt, segments } = setup(PAGE);
  const renderer = pt.createTranslationRenderer({ mode: 'bilingual' });
  renderer.markPending(segments);
  assert.equal(document.querySelectorAll('.ait-translation-pending').length, segments.length);

  renderer.clearPending([segments[0]]);
  assert.equal(document.querySelectorAll('.ait-translation-pending').length, segments.length - 1);

  renderer.restoreAll();
  assert.equal(document.querySelectorAll('.ait-translation-pending').length, 0);
  assert.equal(renderer.pendingCount(), 0);
});

test('markPending skips runs that left the document', () => {
  const { document, pt, segments } = setup(PAGE);
  const renderer = pt.createTranslationRenderer({ mode: 'bilingual' });
  const loose = segments.find((s) => s.text === 'Loose text');
  for (const node of loose.nodes) node.remove();

  renderer.markPending([loose]);

  assert.equal(document.querySelector('.ait-translation-pending'), null);
  assert.equal(renderer.pendingCount(), 0);
});
