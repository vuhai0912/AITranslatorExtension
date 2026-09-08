import { applyTheme, applyUiLanguage } from './shared/ui-theme-and-language.js';
import { createChromeSettingsStore } from './shared/settings-store.js';
import { populateLanguageSelect } from './shared/language-select-renderer.js';

// Global preferences. Every control saves on change and a small toast
// confirms it; the page re-renders from storage so other windows (the popup,
// a second options tab) stay consistent.
const TOAST_MS = 1500;
const REMOVE_LABEL = { vi: 'Gỡ khỏi danh sách', en: 'Remove from the list' };
const store = createChromeSettingsStore();
let uiLang = 'vi';
let toastTimer = null;

const el = {
  themeInputs: [...document.querySelectorAll('input[name="uiTheme"]')],
  langInputs: [...document.querySelectorAll('input[name="uiLang"]')],
  targetLanguage: document.getElementById('targetLanguage'),
  hoverTranslate: document.getElementById('hoverTranslate'),
  blockedSites: document.getElementById('blockedSites'),
  blockedSitesEmpty: document.getElementById('blockedSitesEmpty'),
  appVersion: document.getElementById('appVersion'),
  toast: document.getElementById('toast'),
};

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
  button.setAttribute('data-vi', REMOVE_LABEL.vi);
  button.setAttribute('data-en', REMOVE_LABEL.en);
  button.setAttribute('data-i18n-attr', 'title');
  button.title = REMOVE_LABEL[uiLang];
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

function render(settings) {
  uiLang = settings.uiLang;
  applyTheme(settings.uiTheme);
  applyUiLanguage(uiLang);
  checkRadio(el.themeInputs, settings.uiTheme);
  checkRadio(el.langInputs, settings.uiLang);
  el.targetLanguage.value = settings.targetLangCode;
  el.hoverTranslate.checked = settings.hoverTranslate;
  renderBlockedSites(settings.blockedSites);
}

const settings = await store.load();
populateLanguageSelect(el.targetLanguage, settings.targetLangCode);
el.appVersion.textContent = chrome.runtime.getManifest().version;
render(settings);

for (const input of el.themeInputs) {
  input.addEventListener('change', () => input.checked && persist({ uiTheme: input.value }));
}
for (const input of el.langInputs) {
  input.addEventListener('change', () => input.checked && persist({ uiLang: input.value }));
}
el.targetLanguage.addEventListener('change', () => persist({ targetLangCode: el.targetLanguage.value }));
el.hoverTranslate.addEventListener('change', () => persist({ hoverTranslate: el.hoverTranslate.checked }));
el.blockedSites.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-site]');
  if (!button) return;
  await store.setSiteBlocked(button.dataset.site, false);
  showToast();
});

store.onChange(async () => render(await store.load()));
