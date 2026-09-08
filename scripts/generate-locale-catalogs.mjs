// Fills locales/<code>.json and _locales/<code>/messages.json for every
// interface language from the English sources, using the project's own
// translation server (batch endpoint). Existing translations are kept; only
// missing keys are sent. Placeholders like {count} must survive, otherwise
// the English text is kept for that key and reported.
//
// The script talks to the server like the extension does: it presents the
// unpacked-build extension origin (override with AIT_ORIGIN) and requests an
// install token, so point --api at a local or staging server, not production.
//
//   node scripts/generate-locale-catalogs.mjs [--api http://localhost:3000] [--only ja,ko] [--force] [--store-only]
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { UI_LANGUAGES } from '../translator-extension/shared/ui-languages.js';

const ROOT = fileURLToPath(new URL('../translator-extension/', import.meta.url));
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
};
const API_BASE = option('--api', process.env.AIT_API_BASE || 'http://localhost:3000');
const ORIGIN = process.env.AIT_ORIGIN || 'chrome-extension://ecmamdndpckplcmpdbcfogpchhaloepb';
const ONLY = option('--only', '').split(',').filter(Boolean);
const FORCE = args.includes('--force');
const STORE_ONLY = args.includes('--store-only'); // regenerate _locales/*/messages.json only
const HAND_WRITTEN = new Set(['en', 'vi']);
const BATCH_MAX_SEGMENTS = 50;
const BATCH_MAX_CHARS = 5500;
const STORE_NAME_MAX = 75;
const STORE_DESCRIPTION_MAX = 132;
// Shorter English sources tried when the translation of the full text does not
// fit the Store limits (Romance languages run 20-30% longer than English).
const STORE_SHORT_SOURCES = {
  extensionName: 'AI Translator - AI translation on hover, selection and pages',
  extensionDescription: 'Instant AI translation: hover, select, or translate whole pages bilingually. 50+ languages.',
};
const STORE_SHORTEST_SOURCES = {
  extensionName: 'AI Translator - Hover, Select, Pages',
  extensionDescription: 'Instant AI translation: hover, select, or whole pages. 50+ languages.',
};
// Chrome only accepts the locale folders it documents; zh-HK stays an
// interface language but gets no Store listing of its own.
const STORE_UNSUPPORTED_LOCALES = new Set(['zh-HK']);

const PROFILE = {
  domain: 'User interface of a browser extension that translates web pages and text with AI',
  register: 'concise, friendly, sentence case; button labels stay short',
  audience: 'everyday users of the extension',
  doNotTranslate: ['AI Translator', 'Chrome', 'Ctrl+Enter', 'Ctrl+C', 'Google'],
  styleNotes: [
    'Keep placeholders such as {seconds} or {done} exactly as written',
    'Translate UI labels the way the browser or the operating system would name them',
  ],
};

const placeholders = (text) => (text.match(/\{\w+\}/g) || []).sort().join(',');
const storeFolder = (code) => code.replace('-', '_');

async function api(path, body, token) {
  const headers = { 'content-type': 'application/json', origin: ORIGIN };
  if (token) headers['x-install-token'] = token;
  const response = await fetch(API_BASE + path, { method: 'POST', headers, body: JSON.stringify(body) });
  const json = await response.json();
  if (!response.ok) throw new Error(`${path} ${response.status}: ${JSON.stringify(json).slice(0, 200)}`);
  return json;
}

function batches(entries) {
  const out = [];
  let current = [];
  let chars = 0;
  for (const entry of entries) {
    if (current.length >= BATCH_MAX_SEGMENTS || chars + entry.text.length > BATCH_MAX_CHARS) {
      out.push(current);
      current = [];
      chars = 0;
    }
    current.push(entry);
    chars += entry.text.length;
  }
  if (current.length) out.push(current);
  return out;
}

async function translateEntries(entries, targetLang, token) {
  const results = new Map();
  for (const group of batches(entries)) {
    const reply = await api('/api/translate/batch', {
      targetLang,
      sourceLang: 'en',
      pageContext: { title: 'AI Translator browser extension' },
      profile: PROFILE,
      segments: group.map((entry) => ({ id: entry.id, text: entry.text })),
    }, token);
    for (const segment of reply.segments) {
      if (segment.text && !segment.error) results.set(segment.id, segment.text);
    }
  }
  return results;
}

async function generateCatalog(code, en, token) {
  const file = `${ROOT}locales/${code}.json`;
  const existing = !FORCE && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const missing = Object.keys(en).filter((key) => typeof existing[key] !== 'string' || !existing[key].trim());
  const kept = [];
  if (missing.length > 0) {
    const translated = await translateEntries(missing.map((key) => ({ id: key, text: en[key] })), code, token);
    for (const key of missing) {
      const text = translated.get(key);
      if (text && placeholders(text) === placeholders(en[key])) existing[key] = text;
      else {
        existing[key] = en[key];
        kept.push(key);
      }
    }
  }
  const ordered = {};
  for (const key of Object.keys(en)) ordered[key] = existing[key];
  writeFileSync(file, `${JSON.stringify(ordered, null, 2)}\n`);
  return { translated: missing.length - kept.length, kept };
}

async function generateStoreMessages(code, en, token) {
  const folder = `${ROOT}_locales/${storeFolder(code)}/`;
  const file = `${folder}messages.json`;
  if (!FORCE && !STORE_ONLY && existsSync(file)) return 'kept';
  const keys = Object.keys(en);
  const translated = await translateEntries(keys.map((key) => ({ id: key, text: en[key].message })), code, token);
  const limits = { extensionName: STORE_NAME_MAX, extensionDescription: STORE_DESCRIPTION_MAX };
  const fits = (key, text) => Boolean(text) && (!limits[key] || text.length <= limits[key]);
  // Retry the entries that do not fit with progressively shorter English sources.
  for (const sources of [STORE_SHORT_SOURCES, STORE_SHORTEST_SOURCES]) {
    const tooLong = keys.filter((key) => limits[key] && !fits(key, translated.get(key)));
    if (tooLong.length === 0) break;
    const shorter = await translateEntries(tooLong.map((key) => ({ id: key, text: sources[key] })), code, token);
    for (const key of tooLong) if (fits(key, shorter.get(key))) translated.set(key, shorter.get(key));
  }
  const out = {};
  const fallbacks = [];
  for (const key of keys) {
    let message = translated.get(key) || en[key].message;
    if (key === 'actionTitle') message = en[key].message; // brand name stays as-is
    if (!fits(key, message)) {
      message = en[key].message;
      fallbacks.push(key);
    }
    out[key] = { message, description: en[key].description };
  }
  mkdirSync(folder, { recursive: true });
  writeFileSync(file, `${JSON.stringify(out, null, 2)}\n`);
  return fallbacks.length ? `english kept for ${fallbacks.join(',')}` : 'ok';
}

const en = JSON.parse(readFileSync(`${ROOT}locales/en.json`, 'utf8'));
const storeEn = JSON.parse(readFileSync(`${ROOT}_locales/en/messages.json`, 'utf8'));
const { token } = await api('/api/install-token', {});
const targets = UI_LANGUAGES.map((l) => l.code).filter((code) => !HAND_WRITTEN.has(code) && (ONLY.length === 0 || ONLY.includes(code)));

for (const code of targets) {
  const started = Date.now();
  const catalog = STORE_ONLY ? { translated: 0, kept: [] } : await generateCatalog(code, en, token);
  const store = STORE_UNSUPPORTED_LOCALES.has(code) ? 'skipped (not a Chrome locale)' : await generateStoreMessages(code, storeEn, token);
  const seconds = Math.round((Date.now() - started) / 1000);
  const kept = catalog.kept.length ? ` (english kept: ${catalog.kept.join(', ')})` : '';
  console.log(`${code}: ${catalog.translated} strings translated${kept}; store ${store}; ${seconds}s`);
}
