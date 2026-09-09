import { applyTheme, applyInterfaceLanguage } from './shared/ui-theme-and-language.js';
import { createChromeSettingsStore } from './shared/settings-store.js';
import { createLanguageDropdown } from './shared/language-dropdown.js';
import { localizedLanguageOptions } from './shared/supported-languages.js';
import { UI_LANGUAGES } from './shared/ui-languages.js';
import { withFlags } from './shared/language-flags.js';

// Global preferences. Every control saves on change and a small toast
// confirms it; the page re-renders from storage so other windows (the popup,
// a second options tab) stay consistent.
const TOAST_MS = 1500;
const store = createChromeSettingsStore();
let t = null; // translator for the current interface language
let toastTimer = null;
let targetLanguage = null; // target language picker
let uiLanguage = null; // interface language picker
let renderSequence = 0; // only the newest render may touch the DOM after awaiting the catalog

const el = {
  themeInputs: [...document.querySelectorAll('input[name="uiTheme"]')],
  uiLanguage: document.getElementById('uiLanguage'),
  targetLanguage: document.getElementById('targetLanguage'),
  hoverTranslate: document.getElementById('hoverTranslate'),
  blockedSites: document.getElementById('blockedSites'),
  blockedSitesEmpty: document.getElementById('blockedSitesEmpty'),
  appVersion: document.getElementById('appVersion'),
  toast: document.getElementById('toast'),
};

const pickerStrings = () => ({ search: t('picker.search'), noResults: t('picker.noResults') });

function showToast() {
  el.toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('visible'), TOAST_MS);
}

async function persist(patch) {
  await store.save(patch);
  showToast();
}

function checkRadio(inputs, value) {
  for (const input of inputs) input.checked = input.value === value;
}

function removeButton(site) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'icon-button';
  button.dataset.site = site;
  button.setAttribute('data-i18n', 'options.removeSite');
  button.setAttribute('data-i18n-attr', 'title');
  button.title = t('options.removeSite');
  button.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M18 6 6 18M6 6l12 12" /></svg>';
  return button;
}

function renderBlockedSites(sites) {
  el.blockedSites.replaceChildren(...sites.map((site) => {
    const item = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = site;
    item.append(name, removeButton(site));
    return item;
  }));
  el.blockedSitesEmpty.classList.toggle('hidden', sites.length > 0);
}

async function render(settings) {
  const sequence = (renderSequence += 1);
  applyTheme(settings.uiTheme);
  const next = await applyInterfaceLanguage(settings.uiLang);
  if (sequence !== renderSequence) return; // a later change already re-rendered
  t = next;
  checkRadio(el.themeInputs, settings.uiTheme);
  uiLanguage.value = settings.uiLang;
  uiLanguage.setStrings(pickerStrings());
  targetLanguage.value = settings.targetLangCode;
  targetLanguage.setLanguages(withFlags(localizedLanguageOptions(t.code)));
  targetLanguage.setStrings(pickerStrings());
  el.hoverTranslate.checked = settings.hoverTranslate;
  renderBlockedSites(settings.blockedSites);
}

const settings = await store.load();
t = await applyInterfaceLanguage(settings.uiLang);
uiLanguage = createLanguageDropdown(el.uiLanguage, {
  languages: withFlags(UI_LANGUAGES),
  value: settings.uiLang,
  strings: pickerStrings(),
  labelledBy: 'uiLanguageLabel',
  icons: true,
  onChange: (code) => persist({ uiLang: code }),
});
targetLanguage = createLanguageDropdown(el.targetLanguage, {
  languages: withFlags(localizedLanguageOptions(t.code)),
  value: settings.targetLangCode,
  strings: pickerStrings(),
  labelledBy: 'targetLanguageLabel',
  icons: true,
  onChange: (code) => persist({ targetLangCode: code }),
});
el.appVersion.textContent = chrome.runtime.getManifest().version;
await render(settings);

for (const input of el.themeInputs) {
  input.addEventListener('change', () => input.checked && persist({ uiTheme: input.value }));
}
el.hoverTranslate.addEventListener('change', () => persist({ hoverTranslate: el.hoverTranslate.checked }));
el.blockedSites.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-site]');
  if (!button) return;
  await store.setSiteBlocked(button.dataset.site, false);
  showToast();
});

store.onChange(async () => render(await store.load()));
