import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPage, runContentScripts, PAGE_TRANSLATION_SCRIPTS } from './helpers/load-content-script-in-jsdom.js';

function setup(html) {
  const dom = createPage(html);
  const ns = runContentScripts(dom, PAGE_TRANSLATION_SCRIPTS);
  return { dom, document: dom.window.document, codec: ns.pageTranslation };
}

const SAMPLE = '<p id="p">Run <code>pnpm install</code> on the <a href="/x">server <b>now</b></a> first.<br>Next</p>';

test('encodes inline elements as numbered placeholders, atomic ones self-closing', () => {
  const { document, codec } = setup(SAMPLE);
  const { text, placeholders } = codec.encodeInlineNodes([...document.getElementById('p').childNodes]);

  assert.equal(text, 'Run <i1/> on the <i2>server <i3>now</i3></i2> first.<i4/>Next');
  assert.deepEqual(Array.from(placeholders, (p) => [p.token, p.element.tagName, p.atomic]), [
    ['i1', 'CODE', true], ['i2', 'A', false], ['i3', 'B', false], ['i4', 'BR', true],
  ]);
});

test('collapses runs of whitespace inside text nodes', () => {
  const { document, codec } = setup('<p id="p">Hello   \n   world <em>and\n  more</em></p>');
  const { text } = codec.encodeInlineNodes([...document.getElementById('p').childNodes]);

  assert.equal(text, 'Hello world <i1>and more</i1>');
});

test('treats inline elements without letters and notranslate spans as atomic', () => {
  const { document, codec } = setup('<p id="p">Total: <span>42</span> <span class="notranslate">ACME</span> <img src="x.png" alt="logo"> ok</p>');
  const { text, placeholders } = codec.encodeInlineNodes([...document.getElementById('p').childNodes]);

  assert.equal(text, 'Total: <i1/> <i2/> <i3/> ok');
  assert.ok(placeholders.every((p) => p.atomic));
});

test('decodes a translation into a fragment with cloned inline elements, leaving the original untouched', () => {
  const { document, codec } = setup(SAMPLE);
  const p = document.getElementById('p');
  const { placeholders } = codec.encodeInlineNodes([...p.childNodes]);

  const fragment = codec.decodeTranslatedText('Chạy <i1/> trên <i2>máy chủ <i3>ngay</i3></i2> trước.<i4/>Tiếp', placeholders, { clone: true });

  assert.ok(fragment);
  const nodes = [...fragment.childNodes];
  assert.deepEqual(nodes.map((n) => (n.nodeType === 3 ? n.data : n.tagName)), ['Chạy ', 'CODE', ' trên ', 'A', ' trước.', 'BR', 'Tiếp']);
  assert.equal(nodes[1].textContent, 'pnpm install');
  assert.equal(nodes[3].getAttribute('href'), '/x');
  assert.equal(nodes[3].textContent, 'máy chủ ngay');
  assert.equal(nodes[3].querySelector('b').textContent, 'ngay');
  assert.equal(p.textContent, 'Run pnpm install on the server now first.Next'); // original intact
  assert.equal(p.querySelector('code').isConnected, true);
});

test('decoding without clone moves the original inline elements into the fragment', () => {
  const { document, codec } = setup(SAMPLE);
  const p = document.getElementById('p');
  const { placeholders } = codec.encodeInlineNodes([...p.childNodes]);
  const originalCode = p.querySelector('code');

  const fragment = codec.decodeTranslatedText('Chạy <i1/> trên <i2>máy chủ <i3>ngay</i3></i2> trước.<i4/>Tiếp', placeholders, { clone: false });

  assert.equal(fragment.childNodes[1], originalCode);
  assert.equal(fragment.querySelector('a').textContent, 'máy chủ ngay');
});

test('returns null when placeholders are missing, unknown, mismatched or misused', () => {
  const { document, codec } = setup(SAMPLE);
  const { placeholders } = codec.encodeInlineNodes([...document.getElementById('p').childNodes]);

  assert.equal(codec.decodeTranslatedText('Chạy trên máy chủ trước.', placeholders), null); // all missing
  assert.equal(codec.decodeTranslatedText('Chạy <i1/> <i2>x <i3>y</i3></i2> <i4/> <i9/>', placeholders), null); // unknown
  assert.equal(codec.decodeTranslatedText('Chạy <i1/> <i2>x <i3>y</i2></i3> <i4/>', placeholders), null); // crossed
  assert.equal(codec.decodeTranslatedText('Chạy <i1>x</i1> <i2>x <i3>y</i3></i2> <i4/>', placeholders), null); // atomic as wrapper
  assert.equal(codec.decodeTranslatedText('<i1/><i1/> <i2>x <i3>y</i3></i2> <i4/>', placeholders), null); // duplicate
});

test('stripPlaceholderTags removes every placeholder tag', () => {
  const { codec } = setup('<p></p>');
  assert.equal(codec.stripPlaceholderTags('A <i1/> b <i2>c</i2> d'), 'A  b c d');
});
