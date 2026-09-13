import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPageTranslationTabState } from '../translator-extension/background/page-translation-tab-state.js';

function fakeApi({ topFrameReply = null } = {}) {
  const badges = [];
  const sent = [];
  return {
    badges,
    sent,
    action: {
      setBadgeBackgroundColor: async () => {},
      setBadgeText: async ({ tabId, text }) => { badges.push({ tabId, text }); },
    },
    tabs: {
      sendMessage: async (tabId, message, options) => {
        sent.push({ tabId, message, options });
        if (topFrameReply instanceof Error) throw topFrameReply;
        return topFrameReply;
      },
    },
  };
}

const report = (overrides = {}) => ({
  status: 'translated', targetLang: 'vi', mode: 'bilingual', done: 3, total: 5, busy: true, pausedUntil: 0, error: null, ...overrides,
});
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

test('adds the frames of a tab up into one state and forgets frames that go idle', async () => {
  const api = fakeApi();
  const tabs = createPageTranslationTabState({ api });

  tabs.recordFrame(1, 0, report());
  tabs.recordFrame(1, 7, report({ done: 1, total: 2, busy: false, error: { code: 'NETWORK_ERROR' } }));
  assert.deepEqual(tabs.stateOf(1), {
    status: 'translated', targetLang: 'vi', mode: 'bilingual', done: 4, total: 7, busy: true, pausedUntil: 0, error: { code: 'NETWORK_ERROR' },
  });

  tabs.recordFrame(1, 0, { status: 'idle' });
  assert.equal(tabs.stateOf(1).done, 1);
  tabs.recordFrame(1, 7, { status: 'idle' });
  assert.equal(tabs.stateOf(1), null);
  assert.equal(tabs.hasTab(1), false);
  await flush();
  assert.deepEqual(api.badges.at(-1), { tabId: 1, text: '' });
});

test('after a load completes, a page that is not translating (a new document) clears the note and the badge', async () => {
  const api = fakeApi({ topFrameReply: new Error('Could not establish connection. Receiving end does not exist.') });
  const tabs = createPageTranslationTabState({ api });
  tabs.recordFrame(1, 0, report());
  tabs.recordFrame(1, 3, report());

  const state = await tabs.syncWithPage(1);
  await flush();

  assert.equal(state, null);
  assert.equal(tabs.hasTab(1), false);
  assert.deepEqual(api.sent[0], { tabId: 1, message: { action: 'pageTranslation:getState' }, options: { frameId: 0 } });
  assert.deepEqual(api.badges.at(-1), { tabId: 1, text: '' });
});

test('an idle top frame clears the note too', async () => {
  const tabs = createPageTranslationTabState({ api: fakeApi({ topFrameReply: { ok: true, ...report({ status: 'idle' }) } }) });
  tabs.recordFrame(2, 0, report());

  assert.equal(await tabs.syncWithPage(2), null);
});

test('an iframe that stays "busy" without a word for too long stops counting; the top frame never does', () => {
  let clock = 1000;
  const tabs = createPageTranslationTabState({ api: fakeApi(), now: () => clock, staleIframeMs: 5000 });
  tabs.recordFrame(1, 0, report({ done: 2, total: 2, busy: true }));
  tabs.recordFrame(1, 9, report({ done: 0, total: 40, busy: true }));

  clock += 6000; // the iframe was removed mid-batch and never reported idle
  assert.deepEqual({ done: tabs.stateOf(1).done, total: tabs.stateOf(1).total, busy: tabs.stateOf(1).busy }, { done: 2, total: 2, busy: true });

  tabs.recordFrame(1, 9, report({ done: 40, total: 40, busy: false })); // it speaks again
  assert.equal(tabs.stateOf(1).total, 42);
});

test('a quiet iframe waiting out a rate-limit pause still counts', () => {
  let clock = 1000;
  const tabs = createPageTranslationTabState({ api: fakeApi(), now: () => clock, staleIframeMs: 5000 });
  tabs.recordFrame(1, 9, report({ busy: true, pausedUntil: 60000 }));

  clock += 6000;
  assert.equal(tabs.stateOf(1).busy, true);
});

test('a page still translating (an app that only changed its URL, or a restarted worker) gets its note back', async () => {
  const api = fakeApi({ topFrameReply: { ok: true, ...report({ done: 9, total: 9, busy: false }) } });
  const tabs = createPageTranslationTabState({ api });

  const state = await tabs.syncWithPage(4);
  await flush();

  assert.equal(state.done, 9);
  assert.equal(tabs.stateOf(4).total, 9);
  assert.deepEqual(api.badges.at(-1), { tabId: 4, text: 'VI' });
});
