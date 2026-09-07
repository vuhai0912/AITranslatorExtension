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
