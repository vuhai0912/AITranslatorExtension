import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPage, runContentScripts } from './helpers/load-content-script-in-jsdom.js';

const SCRIPTS = [
  'content/translation-namespace-and-ui-guards.js',
  'content/page-translation/page-translation-node-rules.js',
  'content/page-translation/page-context-collector.js',
];

const PAGE = `
<html lang="en-US"><head><title>Deploy guide</title><meta name="description" content="How to deploy the proxy"></head>
<body>
  <nav><h2>Navigation heading</h2><a href="/">Home</a></nav>
  <main>
    <h1>Deploy guide</h1>
    <h2>Setup</h2>
    <script>var secret = 1;</script>
    <p>${'Main content sentence. '.repeat(30)}</p>
    <h2>Verify</h2>
    <pre>code that should not be sampled</pre>
  </main>
  <footer><p>Footer text</p></footer>
</body></html>`;

test('collects title, description, headings, lang and a sample from the main content', () => {
  const dom = createPage(PAGE, { url: 'https://docs.example.com/deploy?utm_source=x' });
  const pt = runContentScripts(dom, SCRIPTS).pageTranslation;

  const context = pt.collectPageContext({ sampleChars: 300 });

  assert.equal(context.url, 'https://docs.example.com/deploy?utm_source=x');
  assert.equal(context.title, 'Deploy guide');
  assert.equal(context.metaDescription, 'How to deploy the proxy');
  assert.equal(context.lang, 'en-US');
  assert.deepEqual(Array.from(context.headings), ['Navigation heading', 'Deploy guide', 'Setup', 'Verify']);
  assert.ok(context.sample.startsWith('Deploy guide Setup Main content sentence.'));
  assert.ok(context.sample.length <= 300);
  assert.ok(!context.sample.includes('secret'));
  assert.ok(!context.sample.includes('code that should not'));
  assert.ok(!context.sample.includes('Navigation'));
});

test('falls back to the body when there is no main content element', () => {
  const dom = createPage('<html><head><title>T</title></head><body><div><p>Body paragraph text here.</p></div></body></html>');
  const pt = runContentScripts(dom, SCRIPTS).pageTranslation;

  const context = pt.collectPageContext({ sampleChars: 100 });

  assert.equal(context.sample, 'Body paragraph text here.');
  assert.equal(context.metaDescription, '');
  assert.deepEqual(Array.from(context.headings), []);
});

test('caps headings at 12 and trims heading text', () => {
  const headings = Array.from({ length: 15 }, (_, i) => `<h2>  Heading ${i}  </h2>`).join('');
  const dom = createPage(`<body><main>${headings}<p>text</p></main></body>`);
  const pt = runContentScripts(dom, SCRIPTS).pageTranslation;

  const context = pt.collectPageContext({ sampleChars: 100 });

  assert.equal(context.headings.length, 12);
  assert.equal(context.headings[0], 'Heading 0');
});

test('extractVisibleText skips scripts, styles, code blocks and our own UI', () => {
  const dom = createPage('<body><p>Visible one.</p><style>.x{}</style><pre>code</pre><div id="ai-translation">popup</div><p>Visible two.</p></body>');
  const pt = runContentScripts(dom, SCRIPTS).pageTranslation;

  assert.equal(pt.extractVisibleText(dom.window.document.body, 1000), 'Visible one. Visible two.');
});
