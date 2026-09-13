import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerAbortableRequestPort } from '../translator-extension/background/abortable-request-port.js';

const NAME = 'pageTranslation:requests';

function eventHook() {
  const listeners = [];
  return { addListener: (fn) => listeners.push(fn), fire: (...args) => listeners.forEach((fn) => fn(...args)) };
}

function fakeRuntime() {
  const onConnect = eventHook();
  function connect(name = NAME) {
    const port = {
      name,
      posted: [],
      closed: false,
      onMessage: eventHook(),
      onDisconnect: eventHook(),
      postMessage(message) {
        if (port.closed) throw new Error('Attempting to use a disconnected port object');
        port.posted.push(message);
      },
    };
    onConnect.fire(port);
    return port;
  }
  return { runtime: { onConnect }, connect };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function pendingHandler() {
  const calls = [];
  const handler = (message, signal) => new Promise((resolve) => { calls.push({ message, signal, resolve }); });
  return { calls, handler };
}

test('answers each request on its own port with the handler result, keyed by request id', async () => {
  const fake = fakeRuntime();
  registerAbortableRequestPort({
    runtime: fake.runtime,
    name: NAME,
    handlers: { 'pageTranslation:translateBatch': async (message) => ({ ok: true, count: message.segments.length }) },
  });
  const port = fake.connect();

  port.onMessage.fire({ requestId: 7, action: 'pageTranslation:translateBatch', segments: ['a', 'b'] });
  await flush();

  assert.deepEqual(port.posted, [{ requestId: 7, response: { ok: true, count: 2 } }]);
});

test('a page that goes away aborts its running requests and gets no reply', async () => {
  const fake = fakeRuntime();
  const { calls, handler } = pendingHandler();
  registerAbortableRequestPort({ runtime: fake.runtime, name: NAME, handlers: { 'pageTranslation:translateBatch': handler } });
  const port = fake.connect();

  port.onMessage.fire({ requestId: 1, action: 'pageTranslation:translateBatch' });
  port.onMessage.fire({ requestId: 2, action: 'pageTranslation:translateBatch' });
  await flush();
  port.closed = true;
  port.onDisconnect.fire();

  assert.deepEqual(calls.map((call) => call.signal.aborted), [true, true]);
  for (const call of calls) call.resolve({ ok: false, error: { code: 'CANCELLED' } });
  await flush();
  assert.deepEqual(port.posted, []);
});

test('requests of other pages keep running when one page goes away', async () => {
  const fake = fakeRuntime();
  const { calls, handler } = pendingHandler();
  registerAbortableRequestPort({ runtime: fake.runtime, name: NAME, handlers: { 'pageTranslation:translateBatch': handler } });
  const leaving = fake.connect();
  const staying = fake.connect();

  leaving.onMessage.fire({ requestId: 1, action: 'pageTranslation:translateBatch' });
  staying.onMessage.fire({ requestId: 1, action: 'pageTranslation:translateBatch' });
  await flush();
  leaving.onDisconnect.fire();

  assert.equal(calls[0].signal.aborted, true);
  assert.equal(calls[1].signal.aborted, false);
  calls[1].resolve({ ok: true });
  await flush();
  assert.deepEqual(staying.posted, [{ requestId: 1, response: { ok: true } }]);
});

test('each registration serves only its own port name', async () => {
  const fake = fakeRuntime();
  registerAbortableRequestPort({ runtime: fake.runtime, name: NAME, handlers: { translateText: async () => ({ from: 'page' }) } });
  registerAbortableRequestPort({ runtime: fake.runtime, name: 'textTranslation:requests', handlers: { translateText: async () => ({ from: 'text' }) } });
  const textPort = fake.connect('textTranslation:requests');

  textPort.onMessage.fire({ requestId: 1, action: 'translateText' });
  await flush();

  assert.deepEqual(textPort.posted, [{ requestId: 1, response: { from: 'text' } }]);
});

test('ports with another name and unknown actions are ignored', async () => {
  const fake = fakeRuntime();
  let called = 0;
  registerAbortableRequestPort({ runtime: fake.runtime, name: NAME, handlers: { 'pageTranslation:getProfile': async () => { called += 1; return { ok: true }; } } });
  const other = fake.connect('somebody-else');
  const ours = fake.connect();

  other.onMessage.fire({ requestId: 1, action: 'pageTranslation:getProfile' });
  ours.onMessage.fire({ requestId: 1, action: 'toString' });
  ours.onMessage.fire({ requestId: 2, action: 'pageTranslation:unknown' });
  ours.onMessage.fire({ action: 'pageTranslation:getProfile' }); // no request id: nobody to answer
  await flush();

  assert.equal(called, 0);
  assert.deepEqual(ours.posted, []);
  assert.deepEqual(other.posted, []);
});

test('a handler that throws still answers, so the page is not left waiting', async () => {
  const fake = fakeRuntime();
  registerAbortableRequestPort({ runtime: fake.runtime, name: NAME, handlers: { 'pageTranslation:getProfile': async () => { throw new Error('boom'); } } });
  const port = fake.connect();

  port.onMessage.fire({ requestId: 3, action: 'pageTranslation:getProfile' });
  await flush();

  assert.equal(port.posted[0].requestId, 3);
  assert.equal(port.posted[0].response.ok, false);
});
