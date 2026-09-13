import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPage, runContentScripts } from './helpers/load-content-script-in-jsdom.js';

function setup() {
  return runContentScripts(createPage('<body></body>'), [
    'content/translation-namespace-and-ui-guards.js',
    'content/page-translation/background-request-channel.js',
  ]).pageTranslation;
}

function eventHook() {
  const listeners = [];
  return { addListener: (fn) => listeners.push(fn), fire: (...args) => listeners.forEach((fn) => fn(...args)) };
}

function fakeRuntime({ failConnect = false } = {}) {
  const ports = [];
  const runtime = {
    connect({ name }) {
      if (failConnect) throw new Error('Extension context invalidated.');
      const port = {
        name,
        posted: [],
        disconnected: false,
        onMessage: eventHook(),
        onDisconnect: eventHook(),
        postMessage(message) {
          if (port.disconnected) throw new Error('Attempting to use a disconnected port object');
          port.posted.push(message);
        },
        disconnect() { port.disconnected = true; },
      };
      ports.push(port);
      return port;
    },
  };
  return { runtime, ports };
}

test('opens one named port on first use and matches replies to requests by id', async () => {
  const pt = setup();
  const { runtime, ports } = fakeRuntime();
  const channel = pt.createBackgroundRequestChannel({ runtime });

  const batch = channel.request({ action: 'pageTranslation:translateBatch', segments: ['s'] });
  const profile = channel.request({ action: 'pageTranslation:getProfile' });
  assert.equal(ports.length, 1);
  assert.equal(ports[0].name, 'pageTranslation:requests');
  const [batchMessage, profileMessage] = ports[0].posted;
  assert.equal(batchMessage.action, 'pageTranslation:translateBatch');
  assert.notEqual(batchMessage.requestId, profileMessage.requestId);

  const profileReply = { ok: true, profile: {} };
  const batchReply = { ok: true, segments: [] };
  ports[0].onMessage.fire({ requestId: profileMessage.requestId, response: profileReply });
  ports[0].onMessage.fire({ requestId: batchMessage.requestId, response: batchReply });
  assert.equal(await batch, batchReply);
  assert.equal(await profile, profileReply);
});

test('close() disconnects the port, so the background aborts, and settles what is waiting as CANCELLED', async () => {
  const pt = setup();
  const { runtime, ports } = fakeRuntime();
  const channel = pt.createBackgroundRequestChannel({ runtime });

  const pending = channel.request({ action: 'pageTranslation:translateBatch' });
  channel.close();

  assert.equal(ports[0].disconnected, true);
  const response = await pending;
  assert.equal(response.ok, false);
  assert.equal(response.error.code, 'CANCELLED');
});

test('a port dropped by the background settles waiting requests as NETWORK_ERROR and the next request reconnects', async () => {
  const pt = setup();
  const { runtime, ports } = fakeRuntime();
  const channel = pt.createBackgroundRequestChannel({ runtime });

  const pending = channel.request({ action: 'pageTranslation:translateBatch' });
  ports[0].onDisconnect.fire();
  assert.equal((await pending).error.code, 'NETWORK_ERROR');

  channel.request({ action: 'pageTranslation:translateBatch' });
  assert.equal(ports.length, 2);
  assert.equal(ports[1].posted.length, 1);
});

test('a port that died before its disconnect event answers NETWORK_ERROR and is replaced next time', async () => {
  const pt = setup();
  const { runtime, ports } = fakeRuntime();
  const channel = pt.createBackgroundRequestChannel({ runtime });

  channel.request({ action: 'pageTranslation:getProfile' });
  ports[0].disconnected = true;
  const response = await channel.request({ action: 'pageTranslation:translateBatch' });

  assert.equal(response.error.code, 'NETWORK_ERROR');
  channel.request({ action: 'pageTranslation:translateBatch' });
  assert.equal(ports.length, 2);
});

test('a closed channel answers CANCELLED without ever reconnecting', async () => {
  const pt = setup();
  const { runtime, ports } = fakeRuntime();
  const channel = pt.createBackgroundRequestChannel({ runtime });

  channel.request({ action: 'pageTranslation:getProfile' });
  channel.close();
  const late = await channel.request({ action: 'pageTranslation:translateBatch' }); // work of the stopped translation still on its way

  assert.equal(late.error.code, 'CANCELLED');
  assert.equal(ports.length, 1, 'no second port');
  assert.equal(ports[0].posted.length, 1);
});

test('a runtime that can no longer connect (extension reloaded) answers NETWORK_ERROR instead of throwing', async () => {
  const pt = setup();
  const { runtime } = fakeRuntime({ failConnect: true });
  const channel = pt.createBackgroundRequestChannel({ runtime });

  const response = await channel.request({ action: 'pageTranslation:translateBatch' });

  assert.equal(response.error.code, 'NETWORK_ERROR');
});
