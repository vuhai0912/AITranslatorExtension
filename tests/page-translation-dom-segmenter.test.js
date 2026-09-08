import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPage, runContentScripts, PAGE_TRANSLATION_SCRIPTS } from './helpers/load-content-script-in-jsdom.js';

function setup(html) {
  const dom = createPage(html);
  const ns = runContentScripts(dom, PAGE_TRANSLATION_SCRIPTS);
  return { dom, document: dom.window.document, segmenter: ns.pageTranslation };
}

const PAGE = `
<body>
  <h1>Deploy guide</h1>
  <p id="run">Run <code>pnpm install</code> on the <a href="/x">server</a> first.</p>
  <div>Loose text before <p>Nested paragraph.</p> loose after</div>
  <pre>code block text</pre>
  <p class="notranslate">Keep me</p>
  <p translate="no">Keep me too</p>
  <div contenteditable="true">Editable text</div>
  <p hidden>Hidden text</p>
  <p aria-hidden="true">Assistive hidden</p>
  <p>12345 - 67 %</p>
  <ul><li>Item <strong>one</strong></li><li>Item two</li></ul>
  <div id="ai-translation">Our popup text</div>
  <span class="ait-translation-block">Already inserted translation</span>
  <script>var x = 1;</script>
  <p>   </p>
  <button>Save changes</button>
  <a href="/y"><div>Block inside link</div></a>
</body>`;

test('splits a page into block-level segments with inline placeholders', () => {
  const { segmenter, document } = setup(PAGE);
  const segments = segmenter.collectSegments(document.body);

  assert.deepEqual(Array.from(segments, (s) => s.text), [
    'Deploy guide',
    'Run <i1/> on the <i2>server</i2> first.',
    'Loose text before',
    'Nested paragraph.',
    'loose after',
    'Hidden text',
    'Assistive hidden',
    'Item <i1>one</i1>',
    'Item two',
    'Save changes',
    'Block inside link',
  ]);
  assert.ok(segments.every((s, i) => s.id === `s${i + 1}`));
  assert.equal(segments[1].container.id, 'run');
  assert.equal(segments[1].nodes.length, document.getElementById('run').childNodes.length);
  assert.equal(segments[9].container.tagName, 'BUTTON');
});

test('hidden and aria-hidden content is translated: carousels and tabs reveal it later without DOM changes', () => {
  const { segmenter, document } = setup('<body><div class="slide" aria-hidden="true"><h2>Second slide</h2></div><p hidden>Tab two</p></body>');

  const segments = segmenter.collectSegments(document.body);

  assert.deepEqual(Array.from(segments, (s) => s.text), ['Second slide', 'Tab two']);
});

test('children of a flex or grid container are separate block segments, whatever their tag', () => {
  const { segmenter, document } = setup(`<body>
    <nav id="menu" style="display: flex"><a href="/a">Politics &amp; Law</a><a href="/b">Economy</a><span>Sci-Tech</span></nav>
    <div style="display: inline-grid"><span>One</span><span>Two</span></div>
  </body>`);

  const segments = segmenter.collectSegments(document.body);

  assert.deepEqual(Array.from(segments, (s) => s.text), ['Politics & Law', 'Economy', 'Sci-Tech', 'One', 'Two']);
  assert.equal(segments[0].container.tagName, 'A');
  assert.equal(segments[0].container.parentElement.id, 'menu');
});

test('an inline tag laid out as a block by CSS starts its own segment; inline-block stays in the run', () => {
  const { segmenter, document } = setup(`<body>
    <p>Before <a style="display: block" href="/x">Headline link</a> after</p>
    <p>Tag <span style="display: inline-block">chip</span> here</p>
  </body>`);

  const segments = segmenter.collectSegments(document.body);

  assert.deepEqual(Array.from(segments, (s) => s.text), ['Before', 'Headline link', 'after', 'Tag <i1>chip</i1> here']);
});

test('descends into open shadow roots', () => {
  const { segmenter, document } = setup('<body><div id="host"></div></body>');
  const shadow = document.getElementById('host').attachShadow({ mode: 'open' });
  shadow.innerHTML = '<p>Shadow text</p>';

  const segments = segmenter.collectSegments(document.body);

  assert.deepEqual(Array.from(segments, (s) => s.text), ['Shadow text']);
});

test('skips segments whose nodes are already translated', () => {
  const { segmenter, document } = setup('<body><p id="a">First</p><p id="b">Second</p></body>');
  const done = new Set([document.getElementById('a').firstChild]);

  const segments = segmenter.collectSegments(document.body, { isNodeTranslated: (node) => done.has(node) });

  assert.deepEqual(Array.from(segments, (s) => s.text), ['Second']);
});

test('splits oversized paragraphs at sentence boundaries into several segments', () => {
  const sentence = `${'word '.repeat(120).trim()}. `; // ~600 chars
  const { segmenter, document } = setup(`<body><p id="long">${sentence.repeat(4)}</p></body>`);

  const segments = segmenter.collectSegments(document.body, { maxSegmentChars: 1500 });

  assert.ok(segments.length >= 2, `expected a split, got ${segments.length}`);
  assert.ok(segments.every((s) => s.text.length <= 1500));
  assert.ok(segments.every((s) => s.text.endsWith('.')));
  assert.equal(segments.map((s) => s.text).join(' ').replace(/\s+/g, ' '), sentence.repeat(4).trim());
  assert.ok(document.getElementById('long').childNodes.length >= 2); // text node was split in place
});

test('hard-splits a single oversized sentence at whitespace so no segment exceeds the limit', () => {
  const { segmenter, document } = setup(`<body><p>${'word '.repeat(400).trim()}</p></body>`);

  const segments = segmenter.collectSegments(document.body, { maxSegmentChars: 500 });

  assert.ok(segments.length >= 4);
  assert.ok(segments.every((s) => s.text.length <= 500));
});

test('a run containing only a single inline element uses that element as the container', () => {
  const { segmenter, document } = setup('<body><div><span id="lone">Only span text</span></div></body>');

  const segments = segmenter.collectSegments(document.body);

  assert.equal(segments.length, 1);
  assert.equal(segments[0].container.id, 'lone');
  assert.equal(segments[0].text, 'Only span text');
});
