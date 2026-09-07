import { SUPPORTED_LANGUAGES } from './supported-languages.js';

// Fills a <select> with the shared language list. `data-name` carries the
// English name (kept for backwards compatibility with stored targetLangName).
export function populateLanguageSelect(select, selectedCode) {
  select.innerHTML = '';
  for (const language of SUPPORTED_LANGUAGES) {
    const option = document.createElement('option');
    option.value = language.code;
    option.dataset.name = language.name;
    option.textContent = language.label;
    select.appendChild(option);
  }
  if (selectedCode) select.value = selectedCode;
}
