import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPage, runContentScripts } from './helpers/load-content-script-in-jsdom.js';

function eventHook() {
  const listeners = [];
  return { addListener: (fn) => listeners.push(fn), fire: (...args) => listeners.forEach((fn) => fn(...args)) };
}

function setup({ failConnect = false } = {}) {
  const ns = runContentScripts(createPage('<body></body>'), [
    'content/translation-namespace-and-ui-guards.js',
    'content/selection-translation-request.js',
  ]);
  const seen = { results: [], notices: [], iconsRemoved: 0, messages: [] };
  ns.showTranslationResult = (message) => seen.results.push(message);
  ns.showInPageNotice = (text) => seen.notices.push(text);
  ns.removeTranslateIcon = () => { seen.iconsRemoved += 1; };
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
    sendMessage(message) {
      seen.messages.push(message);
      return Promise.resolve({ userMessage: 'Dịch vụ dịch tạm thời không khả dụng. Thử lại sau.' });
    },
  };
  return { ns, seen, ports, runtime };
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const POSITION = { left: 10, top: 20, bottom: 40, right: 90, width: 80, height: 20 };

test('sends the selection over its own port and shows the translation where it was selected', async () => {
  const { ns, seen, ports, runtime } = setup();

  ns.requestSelectionTranslation('Hello there', POSITION, { runtime });
  assert.equal(ns.state.translationInProgress, true);
  assert.equal(ports[0].name, 'textTranslation:requests');
  assert.equal(ports[0].posted[0].action, 'translateText');
  assert.equal(ports[0].posted[0].requestId, 1);
  assert.equal(ports[0].posted[0].text, 'Hello there');

  ports[0].onMessage.fire({ requestId: 1, response: { ok: true, translation: 'Xin chào', source: 'ai' } });

  assert.equal(seen.results.length, 1);
  assert.equal(seen.results[0].translation, 'Xin chào');
  assert.equal(seen.results[0].position, POSITION);
  assert.equal(ns.state.translationInProgress, false);
  assert.equal(ports[0].disconnected, true);
});

test('an error reply removes the spinner and shows the message the worker already localized', async () => {
  const { ns, seen, ports, runtime } = setup();

  ns.requestSelectionTranslation('Hello', POSITION, { runtime });
  ports[0].onMessage.fire({ requestId: 1, response: { ok: false, error: { code: 'RATE_LIMITED', userMessage: 'Bạn dịch quá nhanh, chờ 30 giây.' } } });

  assert.equal(seen.iconsRemoved, 1);
  assert.deepEqual(seen.notices, ['Bạn dịch quá nhanh, chờ 30 giây.']);
  assert.equal(seen.messages.length, 0, 'no need to ask the worker for a wording');
  assert.equal(ns.state.translationInProgress, false);
});

test('no answer before the timeout: the port is closed (aborting the request upstream), the spinner goes and a notice explains', async () => {
  const { ns, seen, ports, runtime } = setup();

  ns.requestSelectionTranslation('A very long selection', POSITION, { runtime, timeoutMs: 20 });
  await wait(60);

  assert.equal(ports[0].disconnected, true);
  assert.equal(seen.iconsRemoved, 1);
  assert.equal(ns.state.translationInProgress, false, 'selection translation works again');
  assert.equal(seen.messages[0].action, 'localizeErrorMessage');
  assert.equal(seen.messages[0].code, 'TRANSLATION_UNAVAILABLE');
  assert.deepEqual(seen.notices, ['Dịch vụ dịch tạm thời không khả dụng. Thử lại sau.']);

  ports[0].onMessage.fire({ requestId: 1, response: { ok: true, translation: 'late' } });
  assert.equal(seen.results.length, 0, 'a reply after giving up is ignored');
});

test('a worker that goes away before answering frees the selection at once', async () => {
  const { ns, seen, ports, runtime } = setup();

  ns.requestSelectionTranslation('Hello', POSITION, { runtime });
  ports[0].onDisconnect.fire();
  await wait(0);

  assert.equal(ns.state.translationInProgress, false);
  assert.equal(seen.iconsRemoved, 1);
  assert.equal(seen.notices.length, 1);
});

test('a new request cancels the previous one, whose late reply is ignored', async () => {
  const { ns, seen, ports, runtime } = setup();

  ns.requestSelectionTranslation('First', POSITION, { runtime });
  ns.requestSelectionTranslation('Second', POSITION, { runtime });
  assert.equal(ports[0].disconnected, true, 'the first request is aborted upstream');

  ports[0].onMessage.fire({ requestId: 1, response: { ok: true, translation: 'first' } });
  ports[1].onMessage.fire({ requestId: 1, response: { ok: true, translation: 'second' } });

  assert.deepEqual(seen.results.map((result) => result.translation), ['second']);
  assert.equal(ns.state.translationInProgress, false);
});

test('a runtime that cannot connect (extension reloaded) frees the selection instead of throwing', () => {
  const { ns, seen, runtime } = setup({ failConnect: true });

  ns.requestSelectionTranslation('Hello', POSITION, { runtime });

  assert.equal(ns.state.translationInProgress, false);
  assert.equal(seen.iconsRemoved, 1);
});
