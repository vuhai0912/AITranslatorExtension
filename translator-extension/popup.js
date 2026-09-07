import { populateLanguageSelect } from './shared/language-select-renderer.js';
import { applyTheme, applyUiLanguage } from './shared/ui-theme-and-language.js';
import { bindPageTranslationControls } from './popup-page-translation-controls.js';

const SUCCESS_MESSAGE_MS = 3000;

// Pending settings: only written to storage when the user clicks Save.
let settings = {};
let uiLang = 'vi';

const el = {
  targetLanguage: document.getElementById('targetLanguage'),
  themeToggle: document.getElementById('themeToggle'),
  langToggle: document.getElementById('langToggle'),
  hoverTranslateToggle: document.getElementById('hoverTranslateToggle'),
  blockHoverTranslate: document.getElementById('blockHoverTranslate'),
  saveSettings: document.getElementById('saveSettings'),
  successMessage: document.getElementById('successMessage'),
  openSidePanel: document.getElementById('openSidePanel'),
  sidePanelHint: document.getElementById('sidePanelHint'),
};

function queryActiveTab() {
  return new Promise((resolve) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => resolve(tabs[0] || null));
  });
}

function loadSettings() {
  return new Promise((resolve) => {
    chrome.storage.sync.get(['targetLangCode', 'targetLangName', 'uiTheme', 'uiLang', 'hoverTranslate'], (data) => {
      settings = { ...data };
      uiLang = data.uiLang || 'vi';
      populateLanguageSelect(el.targetLanguage, data.targetLangCode || 'vi');
      el.themeToggle.checked = data.uiTheme === 'dark';
      applyTheme(data.uiTheme || 'light');
      el.langToggle.checked = data.uiLang === 'en';
      applyUiLanguage(uiLang);
      el.hoverTranslateToggle.checked = Boolean(data.hoverTranslate);
      resolve();
    });
  });
}

function bindSettingsForm(pageControls) {
  el.themeToggle.addEventListener('change', (e) => {
    settings.uiTheme = e.target.checked ? 'dark' : 'light';
    applyTheme(settings.uiTheme);
  });
  el.langToggle.addEventListener('change', (e) => {
    settings.uiLang = e.target.checked ? 'en' : 'vi';
    uiLang = settings.uiLang;
    applyUiLanguage(settings.uiLang);
    pageControls.render();
  });
  el.hoverTranslateToggle.addEventListener('change', (e) => {
    settings.hoverTranslate = e.target.checked;
  });
  el.targetLanguage.addEventListener('change', (e) => {
    const option = e.target.options[e.target.selectedIndex];
    settings.targetLangCode = option.value; // Google Translate / server code
    settings.targetLangName = option.dataset.name; // English name, kept for compatibility
  });

  el.saveSettings.addEventListener('click', () => {
    chrome.storage.sync.set({
      targetLangCode: settings.targetLangCode,
      targetLangName: settings.targetLangName,
      uiTheme: settings.uiTheme,
      uiLang: settings.uiLang,
      hoverTranslate: settings.hoverTranslate,
    }, () => {
      applyTheme(settings.uiTheme);
      applyUiLanguage(settings.uiLang);
      el.successMessage.classList.remove('hidden');
      el.successMessage.classList.add('visible');
      setTimeout(() => {
        el.successMessage.classList.remove('visible');
        el.successMessage.classList.add('hidden');
      }, SUCCESS_MESSAGE_MS);
    });
  });
}

// Per-site hover block: applies immediately (reloads the tab), independent of Save.
function bindSiteBlockToggle(tab) {
  let currentSite = null;
  try {
    currentSite = tab ? new URL(tab.url).hostname : null;
  } catch (_error) {
    currentSite = null;
  }
  if (!currentSite) return;

  chrome.storage.sync.get(['blockedSites'], (data) => {
    el.blockHoverTranslate.checked = (data.blockedSites || []).includes(currentSite);
  });

  el.blockHoverTranslate.addEventListener('change', (e) => {
    chrome.storage.sync.get(['blockedSites'], (data) => {
      let blockedSites = data.blockedSites || [];
      if (e.target.checked) {
        if (!blockedSites.includes(currentSite)) blockedSites.push(currentSite);
      } else {
        blockedSites = blockedSites.filter((site) => site !== currentSite);
      }
      chrome.storage.sync.set({ blockedSites }, () => {
        chrome.tabs.reload(tab.id);
      });
    });
  });
}

// Opens the side panel text translator. sidePanel.open must run inside the
// click handler (user gesture); the tab was read at popup load for that.
function bindSidePanelLaunch(tab) {
  const supported = Boolean(chrome.sidePanel && typeof chrome.sidePanel.open === 'function');
  if (!supported) {
    el.openSidePanel.disabled = true;
    el.sidePanelHint.classList.remove('hidden');
    return;
  }
  el.openSidePanel.addEventListener('click', () => {
    const target = tab ? { tabId: tab.id } : { windowId: chrome.windows.WINDOW_ID_CURRENT };
    chrome.sidePanel.open(target).then(() => window.close()).catch((error) => {
      console.error('sidePanel.open failed:', error);
      el.sidePanelHint.classList.remove('hidden');
    });
  });
}

const tab = await queryActiveTab();
await loadSettings();
const pageControls = bindPageTranslationControls({ tab, getUiLang: () => uiLang });
bindSettingsForm(pageControls);
bindSiteBlockToggle(tab);
bindSidePanelLaunch(tab);
