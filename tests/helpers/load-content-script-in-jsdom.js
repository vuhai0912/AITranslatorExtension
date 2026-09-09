// Runs classic (non-module) content scripts inside a jsdom window so they see
// the page's `document`, `Node`, `NodeFilter` and share `globalThis.AITranslator`
// exactly like in Chrome. Scripts are evaluated in load order.
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const EXTENSION_ROOT = new URL('../../translator-extension/', import.meta.url);

export function createPage(html, { url = 'https://docs.example.com/deploy' } = {}) {
  const dom = new JSDOM(`<!DOCTYPE html>${html}`, { url, pretendToBeVisual: true, runScripts: 'outside-only' });
  dom.window.AITranslator = {};
  return dom;
}

export function runContentScripts(dom, relativePaths) {
  const context = dom.getInternalVMContext();
  for (const relativePath of relativePaths) {
    const code = readFileSync(new URL(relativePath, EXTENSION_ROOT), 'utf8');
    vm.runInContext(code, context, { filename: relativePath });
  }
  return dom.window.AITranslator;
}

export const PAGE_TRANSLATION_SCRIPTS = [
  'content/translation-namespace-and-ui-guards.js',
  'content/page-translation/page-translation-node-rules.js',
  'content/page-translation/inline-placeholder-codec.js',
  'content/page-translation/dom-segmenter.js',
  'content/page-translation/page-chrome-detector.js',
  'content/page-translation/bilingual-placement-rules.js',
  'content/page-translation/translation-layout-guard.js',
  'content/page-translation/translation-block-builder.js',
];
