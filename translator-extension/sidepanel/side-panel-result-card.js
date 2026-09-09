import { localizedLanguageName } from '../shared/supported-languages.js';
import { translationErrorMessage } from '../shared/translation-error-messages.js';

const COPIED_FEEDBACK_MS = 1500;

// The result card under the Translate button: the target language's name,
// an AI / fallback badge, the translated text and a Copy button. Hidden
// until there is something to show.
export function createResultCard({ section, languageEl, badgeEl, textEl, copyButton, getT, getUiLang, onError }) {
  let target = null; // language code the shown text was translated into
  const t = (key, params) => getT()(key, params);

  function renderLanguage() {
    languageEl.textContent = target ? localizedLanguageName(target, getUiLang()) : '';
  }

  function show({ translation, source }, targetCode) {
    target = targetCode;
    textEl.textContent = translation;
    const fallback = source === 'google-fallback';
    badgeEl.textContent = fallback ? t('sidePanel.sourceFallback') : t('sidePanel.sourceAi');
    badgeEl.classList.toggle('fallback', fallback);
    renderLanguage();
    section.classList.remove('hidden');
  }

  function hide() {
    section.classList.add('hidden');
    textEl.textContent = '';
    target = null;
  }

  async function copy() {
    const text = textEl.textContent;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      copyButton.textContent = t('sidePanel.copied');
      setTimeout(() => {
        copyButton.textContent = t('sidePanel.copy');
      }, COPIED_FEEDBACK_MS);
    } catch (_error) {
      onError(translationErrorMessage({ code: 'CLIPBOARD_ERROR' }, getT()));
    }
  }

  copyButton.addEventListener('click', copy);
  return { show, hide, renderLanguage, text: () => textEl.textContent };
}
