import { test } from 'node:test';
import assert from 'node:assert/strict';
import { requestTextTranslation, TEXT_TRANSLATION_PORT_NAME } from '../translator-extension/shared/text-translation-request.js';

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
        postMessage(message) { port.posted.push(message); },
        disconnect() { port.disconnected = true; },
      };
      ports.push(port);
      return port;
    },
  };
  return { runtime, ports };
}

test('asks over its own port and resolves with the reply, then closes the port', async () => {
  const { runtime, ports } = fakeRuntime();

  const pending = requestTextTranslation({ text: 'Hello', targetLang: 'vi', sourceLang: 'en' }, { runtime });
  assert.equal(ports[0].name, TEXT_TRANSLATION_PORT_NAME);
  assert.deepEqual(ports[0].posted, [{ action: 'translateText', requestId: 1, text: 'Hello', targetLang: 'vi', sourceLang: 'en' }]);

  ports[0].onMessage.fire({ requestId: 1, response: { ok: true, translation: 'Xin chào', source: 'ai' } });

  assert.deepEqual(await pending, { ok: true, translation: 'Xin chào', source: 'ai' });
  assert.equal(ports[0].disconnected, true);
});

test('a worker that goes away before answering resolves NETWORK_ERROR', async () => {
  const { runtime, ports } = fakeRuntime();

  const pending = requestTextTranslation({ text: 'Hello', targetLang: 'vi' }, { runtime });
  ports[0].onDisconnect.fire();

  assert.deepEqual(await pending, { ok: false, error: { code: 'NETWORK_ERROR' } });
});

test('a runtime that cannot connect (extension reloaded) resolves NETWORK_ERROR instead of throwing', async () => {
  const { runtime } = fakeRuntime({ failConnect: true });

  assert.deepEqual(await requestTextTranslation({ text: 'Hello', targetLang: 'vi' }, { runtime }), { ok: false, error: { code: 'NETWORK_ERROR' } });
});

test('messages for another request id are ignored', async () => {
  const { runtime, ports } = fakeRuntime();

  const pending = requestTextTranslation({ text: 'Hello', targetLang: 'vi' }, { runtime });
  ports[0].onMessage.fire({ requestId: 2, response: { ok: true, translation: 'wrong' } });
  ports[0].onMessage.fire({ requestId: 1, response: { ok: true, translation: 'right' } });

  assert.equal((await pending).translation, 'right');
});
