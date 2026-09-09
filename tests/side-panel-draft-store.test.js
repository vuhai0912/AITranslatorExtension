import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDraftStore } from '../translator-extension/sidepanel/side-panel-draft-store.js';

function fakeStorage() {
  const data = {};
  return {
    data,
    async get(key) { return { [key]: data[key] }; },
    async set(items) { Object.assign(data, items); },
    async remove(key) { delete data[key]; },
  };
}

function fakeTimers() {
  const pending = [];
  return {
    setTimeout(fn, ms) { const id = pending.length + 1; pending.push({ id, fn, ms }); return id; },
    clearTimeout(id) { const idx = pending.findIndex((p) => p.id === id); if (idx >= 0) pending.splice(idx, 1); },
    async flush() { const toRun = pending.splice(0); for (const p of toRun) await p.fn(); },
    pendingCount: () => pending.length,
  };
}

test('load returns null when nothing was saved', async () => {
  const store = createDraftStore({ storage: fakeStorage(), timers: fakeTimers() });
  assert.equal(await store.load(), null);
});

test('a picked source language round-trips; automatic detection is not stored', async () => {
  const storage = fakeStorage();
  const store = createDraftStore({ storage, timers: fakeTimers() });

  store.save({ text: 'Bonjour', targetLang: 'vi', sourceLang: 'fr' });
  await store.flush();
  assert.deepEqual(await store.load(), { text: 'Bonjour', targetLang: 'vi', sourceLang: 'fr' });

  store.save({ text: 'Hello', targetLang: 'vi', sourceLang: undefined });
  await store.flush();
  assert.deepEqual(await store.load(), { text: 'Hello', targetLang: 'vi' });
});

test('save is debounced: only the last draft within the window is written', async () => {
  const storage = fakeStorage();
  const timers = fakeTimers();
  const store = createDraftStore({ storage, timers, debounceMs: 300 });

  store.save({ text: 'a', targetLang: 'vi' });
  store.save({ text: 'ab', targetLang: 'vi' });
  store.save({ text: 'abc', targetLang: 'en' });
  assert.equal(timers.pendingCount(), 1);
  assert.equal(storage.data.sidePanelDraft, undefined);

  await timers.flush();
  assert.deepEqual(storage.data.sidePanelDraft, { text: 'abc', targetLang: 'en' });
  assert.deepEqual(await store.load(), { text: 'abc', targetLang: 'en' });
});

test('flush writes the pending draft immediately', async () => {
  const storage = fakeStorage();
  const timers = fakeTimers();
  const store = createDraftStore({ storage, timers });

  store.save({ text: 'pending', targetLang: 'vi' });
  await store.flush();

  assert.deepEqual(storage.data.sidePanelDraft, { text: 'pending', targetLang: 'vi' });
  assert.equal(timers.pendingCount(), 0);
});

test('clear removes the stored draft and cancels a pending save', async () => {
  const storage = fakeStorage();
  const timers = fakeTimers();
  const store = createDraftStore({ storage, timers });
  await storage.set({ sidePanelDraft: { text: 'old', targetLang: 'vi' } });

  store.save({ text: 'newer', targetLang: 'vi' });
  await store.clear();
  await timers.flush();

  assert.equal(storage.data.sidePanelDraft, undefined);
  assert.equal(await store.load(), null);
});
