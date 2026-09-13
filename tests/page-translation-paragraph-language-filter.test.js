import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPage, runContentScripts } from './helpers/load-content-script-in-jsdom.js';

const SCRIPTS = [
  'content/translation-namespace-and-ui-guards.js',
  'content/page-translation/paragraph-language-filter.js',
];

const VI = 'Bài viết này nói về một loại trà rất phổ biến ở Việt Nam và nhiều nước châu Á khác.';
const EN = 'This article is about a kind of tea that is very common in Viet Nam and across Asia.';

function setup({ detections = {}, ...options } = {}) {
  const pt = runContentScripts(createPage('<body></body>'), SCRIPTS).pageTranslation;
  const asked = [];
  const detect = async (text) => {
    asked.push(text);
    return detections[text] || { isReliable: false, languages: [] };
  };
  const filter = pt.createParagraphLanguageFilter({ targetLang: 'vi', enabled: true, detect, ...options });
  return { filter, asked };
}

const reliable = (language) => ({ isReliable: true, languages: [{ language, percentage: 99 }] });

test('Gmail is filtered by host name even though its inbox has a main region', () => {
  const pt = runContentScripts(createPage('<body></body>'), SCRIPTS).pageTranslation;
  assert.equal(pt.isParagraphLanguageFilterHost('mail.google.com'), true);
  assert.equal(pt.isParagraphLanguageFilterHost('MAIL.GOOGLE.COM'), true);
  assert.equal(pt.isParagraphLanguageFilterHost('docs.google.com'), false);
  assert.equal(pt.isParagraphLanguageFilterHost(''), false);
});

test('a paragraph already in the target language is skipped', async () => {
  const { filter } = setup({ detections: { [VI]: reliable('vi') } });
  assert.equal(await filter.shouldSkip(VI), true);
});

test('a paragraph in another language is translated', async () => {
  const { filter } = setup({ detections: { [EN]: reliable('en') } });
  assert.equal(await filter.shouldSkip(EN), false);
});

test('short text is never judged, because detection is a coin toss there', async () => {
  const { filter, asked } = setup({ detections: {} });
  assert.equal(await filter.shouldSkip('Hộp thư đến'), false);
  assert.deepEqual(asked, [], 'no detection was even attempted');
});

test('an unreliable detection is not trusted', async () => {
  const { filter } = setup({ detections: { [VI]: { isReliable: false, languages: [{ language: 'vi', percentage: 99 }] } } });
  assert.equal(await filter.shouldSkip(VI), false);
});

test('a weak majority is not trusted either', async () => {
  const { filter } = setup({ detections: { [VI]: { isReliable: true, languages: [{ language: 'vi', percentage: 55 }, { language: 'en', percentage: 45 }] } } });
  assert.equal(await filter.shouldSkip(VI), false);
});

test('regional variants are not confused with each other', async () => {
  const { filter } = setup({ targetLang: 'zh-TW', detections: { [VI]: reliable('zh-CN') } });
  assert.equal(await filter.shouldSkip(VI), false, 'Simplified text still needs translating for a Traditional target');

  const same = setup({ targetLang: 'zh-TW', detections: { [VI]: reliable('zh-TW') } });
  assert.equal(await same.filter.shouldSkip(VI), true);
});

test('a plain target matches the detected regional variant', async () => {
  const { filter } = setup({ targetLang: 'pt', detections: { [VI]: reliable('pt-BR') } });
  assert.equal(await filter.shouldSkip(VI), true);
});

test('the same text is only detected once', async () => {
  const { filter, asked } = setup({ detections: { [VI]: reliable('vi') } });
  await filter.shouldSkip(VI);
  await filter.shouldSkip(VI);
  await filter.shouldSkip(VI);
  assert.equal(asked.length, 1);
});

test('disabled, it judges nothing at all', async () => {
  const { filter, asked } = setup({ enabled: false, detections: { [VI]: reliable('vi') } });
  assert.equal(await filter.shouldSkip(VI), false);
  assert.deepEqual(asked, []);
});

test('a detector that throws leaves the paragraph to be translated', async () => {
  const pt = runContentScripts(createPage('<body></body>'), SCRIPTS).pageTranslation;
  const filter = pt.createParagraphLanguageFilter({
    targetLang: 'vi',
    enabled: true,
    detect: async () => { throw new Error('no detector here'); },
  });
  assert.equal(await filter.shouldSkip(VI), false);
});
