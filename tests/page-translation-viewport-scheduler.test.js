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
    constructor(callback, options) {
      this.callback = callback;
      this.options = options;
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
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const ok = (call) => call.resolve(call.ids.map((id) => ({ id, text: 'T', source: 'ai' })));

function rateLimited(retryAfterMs) {
  return Object.assign(new Error('RATE_LIMITED'), { code: 'RATE_LIMITED', retryAfterMs });
}

test('only visible segments are dispatched, in document order', async () => {
  const pt = setup();
  const { FakeIntersectionObserver, instances } = fakeObserverClass();
  const { calls, translateBatch } = deferredTranslator();
  const segments = makeSegments(['a', 'b', 'c', 'd']);
  const scheduler = pt.createViewportScheduler({ translateBatch, concurrency: 1, IntersectionObserverImpl: FakeIntersectionObserver, initialDelayMs: 0 });

  scheduler.start(segments);
  instances[0].setVisible([segments[2].anchor, segments[0].anchor]);
  await flush();
  assert.deepEqual(calls[0].ids, ['a', 'c']);

  ok(calls[0]);
  await flush();
  assert.equal(calls.length, 1, 'b and d never came into view');
});

test('hidden content (the inbox behind an opened mail) is never sent while it stays hidden', async () => {
  const pt = setup();
  const { FakeIntersectionObserver, instances } = fakeObserverClass();
  const { calls, translateBatch } = deferredTranslator();
  const segments = makeSegments(['inbox1', 'inbox2', 'mail']);
  const scheduler = pt.createViewportScheduler({ translateBatch, concurrency: 1, IntersectionObserverImpl: FakeIntersectionObserver, initialDelayMs: 0 });

  scheduler.start(segments);
  instances[0].setVisible([segments[2].anchor]);
  await flush();
  ok(calls[0]);
  await wait(30);

  assert.deepEqual(calls.map((call) => call.ids), [['mail']]);
  assert.deepEqual({ ...scheduler.stats() }, { total: 3, done: 1, inFlight: 0, sending: 0, pending: 2, queued: 0, pausedUntil: 0, halted: false });
});

test('a hidden segment is sent once it comes into view (tab switched, view restored)', async () => {
  const pt = setup();
  const { FakeIntersectionObserver, instances } = fakeObserverClass();
  const { calls, translateBatch } = deferredTranslator();
  const segments = makeSegments(['panel2']);
  const scheduler = pt.createViewportScheduler({ translateBatch, IntersectionObserverImpl: FakeIntersectionObserver, initialDelayMs: 0 });

  scheduler.start(segments);
  await wait(20);
  assert.equal(calls.length, 0);

  instances[0].setVisible([segments[0].anchor]);
  await flush();
  assert.deepEqual(calls[0].ids, ['panel2']);
});

test('intersecting with an empty rectangle (inside a collapsed iframe) does not count as visible', async () => {
  const pt = setup();
  const { FakeIntersectionObserver, instances } = fakeObserverClass();
  const { calls, translateBatch } = deferredTranslator();
  const segments = makeSegments(['launcher']);
  const scheduler = pt.createViewportScheduler({ translateBatch, IntersectionObserverImpl: FakeIntersectionObserver, initialDelayMs: 0 });
  const report = (height) => instances[0].callback([{ target: segments[0].anchor, isIntersecting: true, intersectionRect: { width: 370, height } }], instances[0]);

  scheduler.start(segments);
  report(0);
  await wait(20);
  assert.equal(calls.length, 0);

  report(18); // the launcher opened
  await flush();
  assert.deepEqual(calls[0].ids, ['launcher']);
});

test('a segment that leaves the look-ahead area before its turn waits again', async () => {
  const pt = setup();
  const { FakeIntersectionObserver, instances } = fakeObserverClass();
  const { calls, translateBatch } = deferredTranslator();
  const segments = makeSegments(['a', 'b']);
  const scheduler = pt.createViewportScheduler({ translateBatch, concurrency: 1, batchMaxSegments: 1, IntersectionObserverImpl: FakeIntersectionObserver, initialDelayMs: 0 });

  scheduler.start(segments);
  instances[0].setVisible(segments.map((s) => s.anchor));
  await flush();
  assert.deepEqual(calls[0].ids, ['a']);
  assert.equal(scheduler.stats().queued, 1, 'b is next in line');

  instances[0].setVisible([segments[1].anchor], false); // scrolled away while a was in flight
  ok(calls[0]);
  await wait(20);

  assert.equal(calls.length, 1);
  assert.equal(scheduler.stats().queued, 0);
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

test('a batch that fails after stop() neither halts nor retries', async () => {
  const pt = setup();
  const { calls, translateBatch } = deferredTranslator();
  let halts = 0;
  const scheduler = pt.createViewportScheduler({ translateBatch, IntersectionObserverImpl: undefined, initialDelayMs: 0, onHalt: () => { halts += 1; } });

  scheduler.start(makeSegments(['a']));
  await flush();
  scheduler.stop();
  calls[0].reject(Object.assign(new Error('CANCELLED'), { code: 'CANCELLED' }));
  await wait(20);

  assert.equal(halts, 0);
  assert.equal(calls.length, 1);
});

test('visible segments are ordered by priority so fresh content jumps the queue', async () => {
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
  const { calls, translateBatch } = deferredTranslator();
  const scheduler = pt.createViewportScheduler({ translateBatch, concurrency: 1, IntersectionObserverImpl: undefined, initialDelayMs: 0 });

  scheduler.start(makeSegments(['a']));
  await flush();
  calls[0].resolve([{ id: 'a', text: 'T', source: 'ai' }]);
  await flush();
  scheduler.addSegments(makeSegments(['z']));
  await flush();

  assert.deepEqual(calls[1].ids, ['z']);
  assert.deepEqual({ ...scheduler.stats() }, { total: 2, done: 1, inFlight: 1, sending: 1, pending: 0, queued: 0, pausedUntil: 0, halted: false });
});

test('without an IntersectionObserver implementation everything counts as visible', async () => {
  const pt = setup();
  const { calls, translateBatch } = deferredTranslator();
  const scheduler = pt.createViewportScheduler({ translateBatch, concurrency: 1, IntersectionObserverImpl: undefined, initialDelayMs: 0 });

  scheduler.start(makeSegments(['a', 'b']));
  await flush();

  assert.deepEqual(calls[0].ids, ['a', 'b']);
});

test('a failure without a retry delay halts the scheduler: the batch counts as done and nothing else is sent', async () => {
  const pt = setup();
  const { calls, translateBatch } = deferredTranslator();
  const progress = [];
  const halts = [];
  const scheduler = pt.createViewportScheduler({
    translateBatch, concurrency: 1, batchMaxSegments: 1, IntersectionObserverImpl: undefined, initialDelayMs: 0,
    onProgress: (p) => progress.push({ done: p.done, halted: p.halted }),
    onHalt: (error) => halts.push(error),
  });

  scheduler.start(makeSegments(['a', 'b', 'c']));
  await flush();
  ok(calls[0]);
  await flush();
  const failure = Object.assign(new Error('INSTALL_TOKEN_INVALID'), { code: 'INSTALL_TOKEN_INVALID', retryAfterMs: 0 });
  calls[1].reject(failure);
  await wait(20);

  assert.equal(calls.length, 2, 'c is never sent');
  assert.deepEqual(progress, [{ done: 1, halted: false }, { done: 2, halted: true }]);
  assert.deepEqual(halts, [failure]);
  scheduler.addSegments(makeSegments(['late']));
  await flush();
  assert.equal(calls.length, 2, 'content added after the halt is not sent either');
});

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

test('three failed attempts in a row halt the scheduler', async () => {
  const pt = setup();
  const { calls, translateBatch } = deferredTranslator();
  const progress = [];
  let halts = 0;
  const scheduler = pt.createViewportScheduler({
    translateBatch, concurrency: 1, IntersectionObserverImpl: undefined, initialDelayMs: 0,
    onProgress: (p) => progress.push(p.done), onHalt: () => { halts += 1; },
  });

  scheduler.start(makeSegments(['a', 'b']));
  await flush();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    calls[attempt].reject(rateLimited(20));
    await wait(50);
  }

  assert.equal(calls.length, 3);
  assert.equal(halts, 1);
  assert.deepEqual({ ...scheduler.stats() }, { total: 2, done: 2, inFlight: 0, sending: 0, pending: 0, queued: 0, pausedUntil: 0, halted: true });
  assert.equal(progress[progress.length - 1], 2);
});

test('batches failing together in one outage count as a single attempt', async () => {
  const pt = setup();
  const { calls, translateBatch } = deferredTranslator();
  let halts = 0;
  const scheduler = pt.createViewportScheduler({ translateBatch, concurrency: 3, batchMaxSegments: 1, IntersectionObserverImpl: undefined, initialDelayMs: 0, onHalt: () => { halts += 1; } });

  scheduler.start(makeSegments(['a', 'b', 'c']));
  await flush();
  assert.equal(calls.length, 3);
  for (const call of calls.slice(0, 3)) call.reject(rateLimited(30));
  await wait(80);

  assert.equal(halts, 0);
  assert.equal(calls.length, 6, 'all three are retried after the pause');
});

test('a success resets the failure streak', async () => {
  const pt = setup();
  const { calls, translateBatch } = deferredTranslator();
  const scheduler = pt.createViewportScheduler({ translateBatch, concurrency: 1, batchMaxSegments: 1, IntersectionObserverImpl: undefined, initialDelayMs: 0 });

  scheduler.start(makeSegments(['a', 'b']));
  await flush();
  calls[0].reject(rateLimited(10)); // streak 1
  await wait(40);
  ok(calls[1]); // a retried and translated: streak 0
  await flush();
  calls[2].reject(rateLimited(10)); // b: streak 1
  await wait(40);
  calls[3].reject(rateLimited(10)); // b again: streak 2
  await wait(40);

  assert.equal(calls.length, 5, 'b gets its third attempt');
  assert.equal(scheduler.stats().halted, false);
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

test('looks ahead two screens below the fold and none above, like Immersive Translate', () => {
  // Their visibleObserverScreens is [0, 0, 2, 0]: content the reader has
  // scrolled past does not need translating ahead of time.
  const pt = setup();
  const { FakeIntersectionObserver, instances } = fakeObserverClass();
  const scheduler = pt.createViewportScheduler({ translateBatch: async () => {}, IntersectionObserverImpl: FakeIntersectionObserver, initialDelayMs: 0 });

  scheduler.start(makeSegments(['a']));
  assert.equal(instances[0].options.rootMargin, '0px 0px 200% 0px');
  assert.equal(instances[0].options.scrollMargin, '0px 0px 200% 0px', 'inside scroll containers too');
});
