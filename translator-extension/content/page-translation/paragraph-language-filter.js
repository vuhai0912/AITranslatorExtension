// Drops paragraphs that already read in the target language, so an app whose
// own interface is written in that language is left alone and only the foreign
// content is sent. This is Immersive Translate's `detectParagraphLanguage`,
// which they switch on per site (their Gmail rule is the reason we have it);
// we switch it on for pages with no article-shaped main content, which catches
// most app-like pages without a rule per site, and by host name for apps that
// do have a main region (Gmail's inbox is a [role="main"]).
//
// Detection runs on the device through chrome.i18n, so it costs no quota and
// no round trip. Short text is left alone: their languageDetectMinTextCount is
// 50 characters, below which a guess is a coin toss.
(function (ns) {
  const pt = ns.pageTranslation = ns.pageTranslation || {};
  const MIN_TEXT_COUNT = 50;
  const MIN_CONFIDENCE = 80; // percent of the text the winning language covers
  const MAX_CACHE_ENTRIES = 2000;
  const FILTERED_HOSTS = new Set(['mail.google.com']);

  pt.isParagraphLanguageFilterHost = function isParagraphLanguageFilterHost(hostname) {
    return FILTERED_HOSTS.has(String(hostname || '').toLowerCase());
  };

  const baseOf = (code) => String(code || '').toLowerCase().split('-')[0];

  // "vi" matches "vi"; "pt" matches "pt-BR"; "zh-TW" does not match "zh-CN".
  function sameLanguage(detected, target) {
    if (!detected || !target) return false;
    if (baseOf(detected) !== baseOf(target)) return false;
    const detectedRegion = String(detected).toLowerCase().split('-')[1];
    const targetRegion = String(target).toLowerCase().split('-')[1];
    if (detectedRegion && targetRegion) return detectedRegion === targetRegion;
    return true;
  }

  pt.createParagraphLanguageFilter = function createParagraphLanguageFilter({
    targetLang,
    enabled = false,
    minTextCount = MIN_TEXT_COUNT,
    detect,
  } = {}) {
    const verdicts = new Map(); // text -> boolean

    async function shouldSkip(text) {
      if (!enabled || typeof detect !== 'function') return false;
      if (!text || text.length < minTextCount) return false;
      if (verdicts.has(text)) return verdicts.get(text);

      let skip = false;
      try {
        const detection = await detect(text);
        const best = ((detection && detection.languages) || [])
          .filter((entry) => entry.language && entry.language !== 'und')
          .sort((a, b) => b.percentage - a.percentage)[0];
        skip = Boolean(
          detection && detection.isReliable
          && best && best.percentage >= MIN_CONFIDENCE
          && sameLanguage(best.language, targetLang)
        );
      } catch (_error) {
        skip = false; // no detector, or it failed: translating is the safe answer
      }

      if (verdicts.size >= MAX_CACHE_ENTRIES) verdicts.clear();
      verdicts.set(text, skip);
      return skip;
    }

    return { shouldSkip };
  };
})(globalThis.AITranslator);
