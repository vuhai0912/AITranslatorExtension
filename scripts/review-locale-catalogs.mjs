// Second-opinion review of generated interface catalogs. For each locale the
// English source and the translation are sent to the project's chat model
// (same credentials as translation-server/.env) with a reviewer prompt; the
// model returns corrected strings only where the translation is wrong or
// unnatural. Fixes that keep the placeholders are applied and listed.
//
//   node scripts/review-locale-catalogs.mjs [--only ja,ko] [--dry-run] [--env ../translation-server/.env]
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { UI_LANGUAGES } from '../translator-extension/shared/ui-languages.js';

const ROOT = fileURLToPath(new URL('../translator-extension/', import.meta.url));
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
};
const ENV_FILE = option('--env', fileURLToPath(new URL('../../translation-server/.env', import.meta.url)));
const ONLY = option('--only', '').split(',').filter(Boolean);
const DRY_RUN = args.includes('--dry-run');
const SKIP = new Set(['en', 'vi']);
const CHUNK = 100; // whole catalog in one call so formality and terminology stay consistent
const FORMALITY_HINTS = { de: 'Use the informal du form throughout, as Google Chrome does in German.' };

function loadEnv(file) {
  const env = {};
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
    if (!match) continue;
    const value = match[2].replace(/\s+#.*$/, '').trim(); // drop inline comments and stray spaces
    env[match[1]] = value.replace(/^(["'])(.*)\1$/, '$2');
  }
  return env;
}

const env = loadEnv(ENV_FILE);
const endpoint = `${(env.TRANSLATOR_BASE_URL || '').replace(/\/+$/, '')}/chat/completions`;
const model = env.TRANSLATOR_PROFILE_MODEL || env.TRANSLATOR_MODEL;
if (!env.TRANSLATOR_API_KEY || !env.TRANSLATOR_BASE_URL || !model) {
  console.error('TRANSLATOR_BASE_URL, TRANSLATOR_API_KEY and TRANSLATOR_MODEL are required in', ENV_FILE);
  process.exit(1);
}

const placeholders = (text) => (text.match(/\{\w+\}/g) || []).sort().join(',');

function reviewPrompt(language) {
  return [
    `You are a senior localization reviewer and native speaker of ${language.name} (${language.code}).`,
    'You review the user interface strings of a browser extension that translates web pages and text with AI.',
    'For each entry you get the English source and the current translation. Report ONLY entries that are wrong,',
    'misleading, ungrammatical, unnatural for a native user, or that use terminology a browser or operating system',
    'would not use. Keep the meaning of the English source. Keep placeholders such as {seconds} exactly. Keep the brand',
    '"AI Translator", "Chrome", "Google", "Ctrl+Enter", "Ctrl+C" unchanged. Prefer short labels for buttons.',
    'Use one consistent level of formality across all entries (the one a browser UI in this language uses) and fix',
    'entries that deviate from it. Keep the same terminology for the same English term across entries.',
    FORMALITY_HINTS[language.code] || '',
    'Output ONLY JSON: {"fixes":[{"key":"...","translation":"...","reason":"..."}]}. Return {"fixes":[]} when everything is fine.',
  ].join(' ');
}

async function reviewChunk(language, entries) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.TRANSLATOR_API_KEY}`, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      model,
      stream: false,
      temperature: 0.1,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: reviewPrompt(language) },
        { role: 'user', content: JSON.stringify({ entries }) },
      ],
    }),
  });
  const raw = await response.text();
  if (!response.ok) throw new Error(`${response.status}: ${raw.slice(0, 200)}`);
  const content = extractContent(raw);
  const parsed = JSON.parse(content.replace(/^```(?:json)?\s*|\s*```$/g, ''));
  return Array.isArray(parsed.fixes) ? parsed.fixes : [];
}

// Some routers answer with server-sent events even when stream is false:
// join the delta contents in that case.
function extractContent(raw) {
  if (!raw.trimStart().startsWith('data:')) {
    const json = JSON.parse(raw);
    return String(json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content || '');
  }
  let content = '';
  for (const line of raw.split(/\r?\n/)) {
    const match = line.match(/^data:\s*(\{.*\})\s*$/);
    if (!match) continue;
    const chunk = JSON.parse(match[1]);
    const choice = chunk.choices && chunk.choices[0];
    content += (choice && ((choice.delta && choice.delta.content) || (choice.message && choice.message.content))) || '';
  }
  return content;
}

const en = JSON.parse(readFileSync(`${ROOT}locales/en.json`, 'utf8'));
const targets = UI_LANGUAGES.filter((l) => !SKIP.has(l.code) && (ONLY.length === 0 || ONLY.includes(l.code)));

for (const language of targets) {
  const file = `${ROOT}locales/${language.code}.json`;
  const catalog = JSON.parse(readFileSync(file, 'utf8'));
  const keys = Object.keys(en);
  const applied = [];
  const rejected = [];
  for (let i = 0; i < keys.length; i += CHUNK) {
    const entries = keys.slice(i, i + CHUNK).map((key) => ({ key, english: en[key], translation: catalog[key] }));
    let fixes = [];
    try {
      fixes = await reviewChunk(language, entries);
    } catch (error) {
      console.log(`${language.code}: review call failed (${error.message})`);
      continue;
    }
    for (const fix of fixes) {
      const key = fix && fix.key;
      const text = fix && typeof fix.translation === 'string' ? fix.translation.trim() : '';
      if (!(key in en) || !text || text === catalog[key]) continue;
      if (placeholders(text) !== placeholders(en[key])) {
        rejected.push(key);
        continue;
      }
      // A "fix" that is far shorter than the current text usually dropped a sentence.
      if (catalog[key].length > 40 && text.length < catalog[key].length * 0.6) {
        rejected.push(key);
        continue;
      }
      applied.push({ key, before: catalog[key], after: text, reason: fix.reason || '' });
      catalog[key] = text;
    }
  }
  if (!DRY_RUN && applied.length > 0) {
    const ordered = {};
    for (const key of keys) ordered[key] = catalog[key];
    writeFileSync(file, `${JSON.stringify(ordered, null, 2)}\n`);
  }
  console.log(`${language.code}: ${applied.length} fix(es)${rejected.length ? `, ${rejected.length} rejected (placeholders or truncated)` : ''}`);
  for (const fix of applied) console.log(`  ${fix.key}: "${fix.before}" -> "${fix.after}" (${fix.reason})`);
}
