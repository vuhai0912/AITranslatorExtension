import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPage, runContentScripts } from './helpers/load-content-script-in-jsdom.js';

const SCRIPTS = ['content/translation-namespace-and-ui-guards.js', 'content/page-translation/dynamic-content-observer.js'];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// Resolves as soon as `batches` reaches `count` (or after 2 s so a failure still reports).
async function settled(batches, count) {
  const deadline = Date.now() + 2000;
  while (batches.length < count && Date.now() < deadline) await wait(10);
}

function setup(html, options = {}) {
  const dom = createPage(html);
  const pt = runContentScripts(dom, SCRIPTS).pageTranslation;
  const document = dom.window.document;
  const batches = [];
  const observer = pt.createDynamicContentObserver({
    root: document.body,
    debounceMs: 20,
    onElementsAdded: (elements) => batches.push(Array.from(elements)),
    ...options,
  });
  observer.start();
  return { document, batches, observer };
}

test('reports newly added elements', async () => {
  const { document, batches } = setup('<body><main id="m"></main></body>');
  const p = document.createElement('p');
  p.textContent = 'Fresh paragraph';
  document.getElementById('m').appendChild(p);
  await settled(batches, 1);

  assert.equal(batches.length, 1);
  assert.deepEqual(batches[0], [p]);
});

test('reports the parent element when only a text node changes (SPA re-render)', async () => {
  const { document, batches } = setup('<body><main><h1 id="h">Quick Start</h1><p id="p">Old text</p></main></body>');
  document.getElementById('h').firstChild.data = 'Installation';
  document.getElementById('p').replaceChildren(document.createTextNode('Brand new text'));
  await settled(batches, 1);

  assert.equal(batches.length, 1);
  assert.deepEqual(new Set(batches[0].map((el) => el.id)), new Set(['h', 'p']));
});

test('ignores our own translation blocks, notices and their descendants', async () => {
  const { document, batches } = setup('<body><p id="p">Text</p></body>');
  const block = document.createElement('span');
  block.className = 'ait-translation-block';
  block.textContent = 'Bản dịch';
  document.getElementById('p').appendChild(block);
  const inner = document.createElement('b');
  inner.textContent = 'x';
  block.appendChild(inner);
  const toast = document.createElement('div');
  toast.setAttribute('data-ait-ignore', '');
  document.body.appendChild(toast);
  await wait(150);

  assert.equal(batches.length, 0);
});

test('ignores nodes the renderer inserted itself (replace mode), but still reports foreign text', async () => {
  const own = new Set();
  const { document, batches } = setup('<body><p id="p">Text</p><p id="q">More</p></body>', { isOwnNode: (node) => own.has(node) });
  const translated = document.createTextNode('Văn bản');
  const clonedLink = document.createElement('a');
  clonedLink.textContent = 'liên kết';
  own.add(translated);
  own.add(clonedLink);
  document.getElementById('p').replaceChildren(translated, clonedLink);
  await wait(150);
  assert.equal(batches.length, 0);

  document.getElementById('q').appendChild(document.createTextNode(' appended by the page'));
  await settled(batches, 1);
  assert.equal(batches.length, 1);
  assert.deepEqual(batches[0].map((el) => el.id), ['q']);
});

test('coalesces a burst of mutations into one callback and stop() ends reporting', async () => {
  const { document, batches, observer } = setup('<body><div id="d"></div></body>');
  const d = document.getElementById('d');
  for (let i = 0; i < 5; i += 1) {
    const p = document.createElement('p');
    p.textContent = `Paragraph ${i}`;
    d.appendChild(p);
  }
  await settled(batches, 1);
  assert.equal(batches.length, 1);
  assert.equal(batches[0].length, 5);

  observer.stop();
  d.appendChild(document.createElement('p'));
  await wait(150);
  assert.equal(batches.length, 1);
});

test('ignores a re-render that puts the same text back (framework repaint)', async () => {
  const { document, batches } = setup('<body><main><p id="p">Steady paragraph text</p></main></body>');
  const p = document.getElementById('p');

  // React-style repaint: the old text node is swapped for a new one carrying
  // the identical string. Nothing to translate, so nothing should be reported.
  p.replaceChildren(document.createTextNode('Steady paragraph text'));
  await wait(60);
  assert.equal(batches.length, 0, 'identical repaint reported nothing');

  // A real edit in the same element still comes through.
  p.replaceChildren(document.createTextNode('Paragraph text that really changed'));
  await settled(batches, 1);
  assert.deepEqual(batches[0], [p]);
});

test('ignores a character-data write that does not change the string', async () => {
  const { document, batches } = setup('<body><main><p id="p">Unchanged sentence for the ticker test</p></main></body>');
  const text = document.getElementById('p').firstChild;

  text.data = 'Unchanged sentence for the ticker test'; // same value written again
  await wait(60);
  assert.equal(batches.length, 0, 'writing the same string reported nothing');

  text.data = 'A genuinely different sentence for the test';
  await settled(batches, 1);
  assert.deepEqual(batches[0], [document.getElementById('p')]);
});
