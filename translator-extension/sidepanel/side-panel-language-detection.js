import { findLanguageByCode } from '../shared/supported-languages.js';

// Picks the most likely usable language from a chrome.i18n.detectLanguage
// result: { isReliable, languages: [{ language, percentage }] }.
// Pure so it can be unit tested without Chrome.
export function pickDetectedLanguage(result, isKnown = () => true) {
  const candidates = result && Array.isArray(result.languages) ? result.languages : [];
  let best = null;
  for (const candidate of candidates) {
    const code = candidate && candidate.language;
    if (!code || code === 'und' || !isKnown(code)) continue;
    const percentage = Number(candidate.percentage) || 0;
    if (!best || percentage > best.percentage) best = { code, percentage };
  }
  return best ? { ...best, reliable: Boolean(result.isReliable) } : null;
}

// Offline detection through Chrome's built-in detector. Returns
// { code, percentage, reliable, language } or null.
export async function detectTextLanguage(text) {
  const api = globalThis.chrome && globalThis.chrome.i18n;
  if (!text || !text.trim() || !api || typeof api.detectLanguage !== 'function') return null;
  const result = await api.detectLanguage(text);
  const picked = pickDetectedLanguage(result, (code) => Boolean(findLanguageByCode(code)));
  return picked ? { ...picked, language: findLanguageByCode(picked.code) } : null;
}
