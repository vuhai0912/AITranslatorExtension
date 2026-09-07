import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPage, runContentScripts } from './helpers/load-content-script-in-jsdom.js';

function setup() {
  const dom = createPage('<body></body>');
  return runContentScripts(dom, [
    'content/translation-namespace-and-ui-guards.js',
    'content/page-translation/translation-batch-planner.js',
    'content/page-translation/viewport-priority-scheduler.js',
  ]).pageTranslation;
}

// Minimal IntersectionObserver stand-in: the test decides what is visible.
function fakeObserverClass() {
  const instances = [];
  class FakeIntersectionObserver {
    constructor(callback) {
      this.callback = callback;
      this.observed = new Set();
      this.disconnected = false;
      instances.push(this);
    }
    observe(el) { this.observed.add(el); }
    unobserve(el) { this.observed.delete(el); }
    disconnect() { this.disconnected = true; this.observed.clear(); }
    setVisible(elements, isIntersecting = true) {
      this.callback(elements.map((target) => ({ target, isIntersecting })), this);
    }
  }
  return { FakeIntersectionObserver, instances };
}

function makeSegments(ids, chars = 10) {
  return ids.map((id) => ({ id, text: 'x'.repeat(chars), anchor: { id } }));
}

function deferredTranslator() {
  const calls = [];
  const translateBatch = (batch) => new Promise((resolve, reject) => {
    calls.push({ ids: Array.from(batch, (s) => s.id), resolve, reject });
  });
  return { calls, translateBatch };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

test('dispatches visible segments before the rest, then continues in document order', async () => {
  const pt = setup();
  const { FakeIntersectionObserver, instances } = fakeObserverClass();
  const { calls, translateBatch } = deferredTranslator();
  const segments = makeSegments(['a', 'b', 'c', 'd']);
  const scheduler = pt.createViewportScheduler({ translateBatch, concurrency: 1, IntersectionObserverImpl: FakeIntersectionObserver, initialDelayMs: 0 });

  scheduler.start(segments);
  instances[0].setVisible([segments[2].anchor]);
  await flush();
  assert.deepEqual(calls[0].ids, ['c']);

  calls[0].resolve(calls[0].ids.map((id) => ({ id, text: 'T', source: 'ai' })));
  await flush();
  assert.deepEqual(calls[1].ids, ['a', 'b', 'd']);
});

test('respects the concurrency limit', async () => {
  const pt = setup();
  const { FakeIntersectionObserver, instances } = fakeObserverClass();
  const { calls, translateBatch } = deferredTranslator();
  const segments = makeSegments(['a', 'b', 'c', 'd', 'e']);
  const scheduler = pt.createViewportScheduler({ translateBatch, concurrency: 2, batchMaxSegments: 1, IntersectionObserverImpl: FakeIntersectionObserver, initialDelayMs: 0 });

  scheduler.start(segments);
  instances[0].setVisible(segments.map((s) => s.anchor));
  await flush();
  assert.equal(calls.length, 2);

  calls[0].resolve([{ id: 'a', text: 'T', source: 'ai' }]);
  await flush();
  assert.equal(calls.length, 3);
});

test('stop() disconnects the observer and dispatches nothing more', async () => {
  const pt = setup();
  const { FakeIntersectionObserver, instances } = fakeObserverClass();
  const { calls, translateBatch } = deferredTranslator();
  const segments = makeSegments(['a', 'b']);
  const scheduler = pt.createViewportScheduler({ translateBatch, concurrency: 1, batchMaxSegments: 1, IntersectionObserverImpl: FakeIntersectionObserver, initialDelayMs: 0 });

  scheduler.start(segments);
  instances[0].setVisible(segments.map((s) => s.anchor));
  await flush();
  scheduler.stop();
  calls[0].resolve([{ id: 'a', text: 'T', source: 'ai' }]);
  await flush();

  assert.equal(calls.length, 1);
  assert.equal(instances[0].disconnected, true);
});

test('beyond the page character cap only visible segments are translated', async () => {
  const pt = setup();
  const { FakeIntersectionObserver, instances } = fakeObserverClass();
  const { calls, translateBatch } = deferredTranslator();
  const segments = makeSegments(['a', 'b', 'c', 'd'], 60);
  const scheduler = pt.createViewportScheduler({ translateBatch, concurrency: 1, batchMaxSegments: 1, pageCharCap: 100, IntersectionObserverImpl: FakeIntersectionObserver, initialDelayMs: 0 });

  scheduler.start(segments);
  await flush();
  calls[0].resolve([{ id: 'a', text: 'T', source: 'ai' }]); // 60 chars done
  await flush();
  calls[1].resolve([{ id: 'b', text: 'T', source: 'ai' }]); // 120 chars done, cap reached
  await flush();
  assert.equal(calls.length, 2);

  instances[0].setVisible([segments[3].anchor]);
  await flush();
  assert.deepEqual(calls[2].ids, ['d']);
});

test('among non-visible segments, priority 0 (main content) goes before priority 1, each in document order', async () => {
  const pt = setup();
  const { FakeIntersectionObserver } = fakeObserverClass();
  const { calls, translateBatch } = deferredTranslator();
  const segments = [
    { id: 'nav1', text: 'x', anchor: {}, priority: 1 },
    { id: 'nav2', text: 'x', anchor: {}, priority: 1 },
    { id: 'main1', text: 'x', anchor: {}, priority: 0 },
    { id: 'main2', text: 'x', anchor: {}, priority: 0 },
  ];
  const scheduler = pt.createViewportScheduler({ translateBatch, concurrency: 1, batchMaxSegments: 3, IntersectionObserverImpl: FakeIntersectionObserver, initialDelayMs: 0 });

  scheduler.start(segments);
  await flush();

  assert.deepEqual(calls[0].ids, ['main1', 'main2', 'nav1']);
});

test('visible segments are also ordered by priority so fresh content jumps the queue', async () => {
  const pt = setup();
  const { FakeIntersectionObserver, instances } = fakeObserverClass();
  const { calls, translateBatch } = deferredTranslator();
  const segments = [
    { id: 'nav', text: 'x', anchor: {}, priority: 1 },
    { id: 'main', text: 'x', anchor: {}, priority: 0 },
    { id: 'fresh', text: 'x', anchor: {}, priority: -1 },
  ];
  const scheduler = pt.createViewportScheduler({ translateBatch, concurrency: 1, batchMaxSegments: 1, IntersectionObserverImpl: FakeIntersectionObserver, initialDelayMs: 0 });

  scheduler.start(segments);
  instances[0].setVisible(segments.map((s) => s.anchor));
  await flush();

  assert.deepEqual(calls[0].ids, ['fresh']);
});

test('addSegments registers new segments after start (dynamic content)', async () => {
  const pt = setup();
  const { FakeIntersectionObserver } = fakeObserverClass();
  const { calls, translateBatch } = deferredTranslator();
  const scheduler = pt.createViewportScheduler({ translateBatch, concurrency: 1, IntersectionObserverImpl: FakeIntersectionObserver, initialDelayMs: 0 });

  scheduler.start(makeSegments(['a']));
  await flush();
  calls[0].resolve([{ id: 'a', text: 'T', source: 'ai' }]);
  await flush();
  scheduler.addSegments(makeSegments(['z']));
  await flush();

  assert.deepEqual(calls[1].ids, ['z']);
  assert.deepEqual({ ...scheduler.stats() }, { total: 2, done: 1, inFlight: 1, pending: 0, pausedUntil: 0 });
});

test('without an IntersectionObserver implementation everything counts as visible', async () => {
  const pt = setup();
  const { calls, translateBatch } = deferredTranslator();
  const scheduler = pt.createViewportScheduler({ translateBatch, concurrency: 1, IntersectionObserverImpl: undefined, initialDelayMs: 0 });

  scheduler.start(makeSegments(['a', 'b']));
  await flush();

  assert.deepEqual(calls[0].ids, ['a', 'b']);
});

test('reports progress after each batch, counting failed batches as done', async () => {
  const pt = setup();
  const { FakeIntersectionObserver } = fakeObserverClass();
  const { calls, translateBatch } = deferredTranslator();
  const progress = [];
  const scheduler = pt.createViewportScheduler({
    translateBatch, concurrency: 1, batchMaxSegments: 1, IntersectionObserverImpl: FakeIntersectionObserver, initialDelayMs: 0,
    onProgress: (p) => progress.push({ ...p }),
  });

  scheduler.start(makeSegments(['a', 'b']));
  await flush();
  calls[0].resolve([{ id: 'a', text: 'T', source: 'ai' }]);
  await flush();
  calls[1].reject(new Error('network'));
  await flush();

  assert.deepEqual(progress.map((p) => ({ done: p.done, total: p.total })), [{ done: 1, total: 2 }, { done: 2, total: 2 }]);
});

function rateLimited(retryAfterMs) {
  return Object.assign(new Error('RATE_LIMITED'), { code: 'RATE_LIMITED', retryAfterMs });
}

test('a rate-limited batch pauses the scheduler and is retried with the same ids after the delay', async () => {
  const pt = setup();
  const { FakeIntersectionObserver, instances } = fakeObserverClass();
  const { calls, translateBatch } = deferredTranslator();
  const segments = makeSegments(['a', 'b', 'c']);
  const scheduler = pt.createViewportScheduler({ translateBatch, concurrency: 1, batchMaxSegments: 2, IntersectionObserverImpl: FakeIntersectionObserver, initialDelayMs: 0 });

  scheduler.start(segments);
  instances[0].setVisible(segments.map((s) => s.anchor));
  await flush();
  assert.deepEqual(calls[0].ids, ['a', 'b']);

  calls[0].reject(rateLimited(120));
  await wait(40);
  assert.equal(calls.length, 1, 'nothing dispatched while paused');
  assert.ok(scheduler.stats().pausedUntil > Date.now(), 'stats expose the pause');

  await wait(160);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1].ids, ['a', 'b'], 'the same batch is retried first');
  assert.equal(scheduler.stats().pausedUntil, 0);
});

test('a batch is given up (counted done) after three rate-limited attempts', async () => {
  const pt = setup();
  const { calls, translateBatch } = deferredTranslator();
  const progress = [];
  const scheduler = pt.createViewportScheduler({ translateBatch, concurrency: 1, IntersectionObserverImpl: undefined, initialDelayMs: 0, onProgress: (p) => progress.push(p.done) });

  scheduler.start(makeSegments(['a']));
  await flush();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    calls[attempt].reject(rateLimited(20));
    await wait(50);
  }

  assert.equal(calls.length, 3);
  assert.deepEqual({ ...scheduler.stats() }, { total: 1, done: 1, inFlight: 0, pending: 0, pausedUntil: 0 });
  assert.equal(progress[progress.length - 1], 1);
});

test('stop() during a pause cancels the pending retry', async () => {
  const pt = setup();
  const { calls, translateBatch } = deferredTranslator();
  const scheduler = pt.createViewportScheduler({ translateBatch, concurrency: 1, IntersectionObserverImpl: undefined, initialDelayMs: 0 });

  scheduler.start(makeSegments(['a']));
  await flush();
  calls[0].reject(rateLimited(30));
  await wait(5);
  scheduler.stop();
  await wait(80);

  assert.equal(calls.length, 1);
});

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
