import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPage, runContentScripts } from './helpers/load-content-script-in-jsdom.js';

function setup() {
  const dom = createPage('<body></body>');
  return runContentScripts(dom, [
    'content/translation-namespace-and-ui-guards.js',
    'content/page-translation/translation-batch-planner.js',
    'content/page-translation/translation-cache.js',
  ]).pageTranslation;
}

const seg = (id, length) => ({ id, text: 'x'.repeat(length) });

test('planBatches groups consecutive segments under the segment and character limits', () => {
  const pt = setup();
  const segments = [seg('a', 100), seg('b', 100), seg('c', 100), seg('d', 250), seg('e', 10)];

  const batches = Array.from(pt.planBatches(segments, { maxSegments: 3, maxChars: 300 }), (b) => Array.from(b, (s) => s.id));

  assert.deepEqual(batches, [['a', 'b', 'c'], ['d', 'e']]);
});

test('planBatches puts an oversized segment alone in its own batch and keeps order', () => {
  const pt = setup();
  const segments = [seg('a', 50), seg('big', 5000), seg('b', 50)];

  const batches = Array.from(pt.planBatches(segments, { maxSegments: 25, maxChars: 4000 }), (b) => Array.from(b, (s) => s.id));

  assert.deepEqual(batches, [['a'], ['big'], ['b']]);
});

test('planBatches returns an empty list for no segments', () => {
  const pt = setup();
  assert.deepEqual(Array.from(pt.planBatches([], {})), []);
});

test('translation cache stores per text + target language and evicts the oldest entries', () => {
  const pt = setup();
  const cache = pt.createTranslationCache({ maxEntries: 2 });

  cache.set('Hello', 'vi', { text: 'Xin chào', source: 'ai' });
  cache.set('Hello', 'ja', { text: 'こんにちは', source: 'ai' });
  assert.deepEqual({ ...cache.get('Hello', 'vi') }, { text: 'Xin chào', source: 'ai' });
  assert.equal(cache.get('Hello', 'fr'), undefined);

  cache.set('Bye', 'vi', { text: 'Tạm biệt', source: 'ai' });
  assert.equal(cache.get('Hello', 'vi'), undefined); // oldest evicted
  assert.equal(cache.size(), 2);
});
