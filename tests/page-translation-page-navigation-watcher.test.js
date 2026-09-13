import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPage, runContentScripts } from './helpers/load-content-script-in-jsdom.js';

const INBOX = 'https://mail.google.com/mail/u/0/#inbox';
const BASE = 'https://mail.google.com/mail/u/0/';

function setup(url = INBOX) {
  const dom = createPage('<body><h2 id="section-2">Two</h2><a name="old-anchor"></a><input name="q"></body>', { url });
  const pt = runContentScripts(dom, [
    'content/translation-namespace-and-ui-guards.js',
    'content/page-translation/page-navigation-watcher.js',
  ]).pageTranslation;
  return { dom, pt };
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('a hash router changing screen is a navigation; anchors, "#top" and a bare "#" are not', () => {
  const { dom, pt } = setup();
  const doc = dom.window.document;

  assert.equal(pt.isSameScreenUrlChange(INBOX, `${BASE}#inbox/FMfcgzQhWT`, doc), false);
  assert.equal(pt.isSameScreenUrlChange(INBOX, `${BASE}#section-2`, doc), true);
  assert.equal(pt.isSameScreenUrlChange(INBOX, `${BASE}#section%2D2`, doc), true);
  assert.equal(pt.isSameScreenUrlChange(INBOX, `${BASE}#old-anchor`, doc), true);
  assert.equal(pt.isSameScreenUrlChange(INBOX, `${BASE}#q`, doc), false, 'a named input is not an anchor');
  assert.equal(pt.isSameScreenUrlChange(INBOX, `${BASE}#`, doc), true);
  assert.equal(pt.isSameScreenUrlChange(BASE, `${BASE}#top`, doc), true);
  assert.equal(pt.isSameScreenUrlChange(BASE, `${BASE}?page=2`, doc), false);
  assert.equal(pt.isSameScreenUrlChange(BASE, 'https://mail.google.com/mail/u/1/', doc), false);
});

test('reports a hash-router screen change once, with where it came from', async () => {
  const { dom, pt } = setup();
  const seen = [];
  const watcher = pt.createPageNavigationWatcher({ win: dom.window, onNavigate: (change) => seen.push(change), pollMs: 10 });

  watcher.start();
  dom.window.location.hash = '#inbox/FMfcgzQhWT';
  await wait(40);
  watcher.stop();

  assert.equal(seen.length, 1);
  assert.equal(seen[0].from, INBOX);
  assert.equal(seen[0].to, `${BASE}#inbox/FMfcgzQhWT`);
});

test('jumping to an anchor on the same page is not reported', async () => {
  const { dom, pt } = setup();
  const seen = [];
  const watcher = pt.createPageNavigationWatcher({ win: dom.window, onNavigate: (change) => seen.push(change), pollMs: 10 });

  watcher.start();
  dom.window.location.hash = '#section-2';
  await wait(40);
  watcher.stop();

  assert.equal(seen.length, 0);
});

test('pushState screen changes are caught by the poll', async () => {
  const { dom, pt } = setup('https://app.example.com/list');
  const seen = [];
  const watcher = pt.createPageNavigationWatcher({ win: dom.window, onNavigate: (change) => seen.push(change), pollMs: 10 });

  watcher.start();
  dom.window.history.pushState({}, '', '/detail/7');
  await wait(40);
  watcher.stop();

  assert.equal(seen.length, 1);
  assert.equal(seen[0].to, 'https://app.example.com/detail/7');
});

test('stop() stops watching', async () => {
  const { dom, pt } = setup();
  const seen = [];
  const watcher = pt.createPageNavigationWatcher({ win: dom.window, onNavigate: (change) => seen.push(change), pollMs: 10 });

  watcher.start();
  watcher.stop();
  dom.window.location.hash = '#inbox/FMfcgzQhWT';
  await wait(40);

  assert.equal(seen.length, 0);
});

test('with the Navigation API, a replaced entry is not a new screen and a pushed one is reported at once', async () => {
  const { dom, pt } = setup();
  const navigation = new EventTarget();
  const win = {
    location: { href: 'https://app.example.com/list' },
    document: dom.window.document,
    navigation,
    addEventListener() {},
    removeEventListener() {},
  };
  const entryChange = (navigationType) => Object.assign(new Event('currententrychange'), { navigationType });
  const seen = [];
  const watcher = pt.createPageNavigationWatcher({ win, onNavigate: (change) => seen.push(change), pollMs: 10 });

  watcher.start();
  win.location.href = 'https://app.example.com/list?filter=open';
  navigation.dispatchEvent(entryChange('replace'));
  await wait(40);
  assert.equal(seen.length, 0, 'neither the event nor the poll reports a replaced entry');

  win.location.href = 'https://app.example.com/detail/7';
  navigation.dispatchEvent(entryChange('push'));
  assert.equal(seen.length, 1);
  watcher.stop();
});
