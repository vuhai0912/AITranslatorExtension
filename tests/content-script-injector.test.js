import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reachPageTranslation, isInjectableUrl } from '../translator-extension/background/content-script-injector.js';

const FILES = ['content/a.js', 'content/b.js'];

function fakeApi({ injected = false, injectable = true } = {}) {
  const calls = { probes: 0, injections: [] };
  const api = {
    runtime: { getManifest: () => ({ content_scripts: [{ js: FILES }] }) },
    tabs: {
      async sendMessage(tabId, message, options) {
        calls.probes += 1;
        assert.equal(message.action, 'pageTranslation:detectLanguage');
        assert.deepEqual(options, { frameId: 0 });
        if (!injected) throw new Error('Could not establish connection. Receiving end does not exist.');
        return { hasText: true, lang: 'en' };
      },
    },
    scripting: {
      async executeScript(details) {
        calls.injections.push(details);
        if (!injectable) throw new Error('Cannot access contents of the page');
        injected = true;
      },
    },
  };
  return { api, calls };
}

test('returns the detection directly when the content script answers', async () => {
  const { api, calls } = fakeApi({ injected: true });
  const detection = await reachPageTranslation({ api, tabId: 7, url: 'https://example.com/' });
  assert.deepEqual(detection, { hasText: true, lang: 'en' });
  assert.equal(calls.injections.length, 0);
});

test('injects the manifest content scripts into every frame once and probes again', async () => {
  const { api, calls } = fakeApi();
  const detection = await reachPageTranslation({ api, tabId: 7, url: 'https://example.com/' });
  assert.deepEqual(detection, { hasText: true, lang: 'en' });
  assert.deepEqual(calls.injections, [{ target: { tabId: 7, allFrames: true }, files: FILES }]);
  assert.equal(calls.probes, 2);
});

test('does not try to inject into pages that cannot run content scripts', async () => {
  const { api, calls } = fakeApi();
  await assert.rejects(reachPageTranslation({ api, tabId: 7, url: 'chrome://extensions/' }), (error) => error.code === 'NO_CONTENT_SCRIPT');
  assert.equal(calls.injections.length, 0);
  assert.equal(isInjectableUrl('file:///C:/doc.html'), true);
  assert.equal(isInjectableUrl(undefined), false);
});

test('reports NO_CONTENT_SCRIPT when the injection itself is refused', async () => {
  const { api, calls } = fakeApi({ injectable: false });
  await assert.rejects(reachPageTranslation({ api, tabId: 7, url: 'https://example.com/' }), (error) => error.code === 'NO_CONTENT_SCRIPT');
  assert.equal(calls.injections.length, 1);
});
