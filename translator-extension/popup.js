import { populateLanguageSelect } from './shared/language-select-renderer.js';
import { applyTheme, applyUiLanguage } from './shared/ui-theme-and-language.js';

const SUCCESS_MESSAGE_MS = 3000;

// Pending settings: only written to storage when the user clicks Save.
let settings = {};
let currentTabId = null;
let currentSite = null;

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

function loadSettings() {
  chrome.storage.sync.get(['targetLangCode', 'targetLangName', 'uiTheme', 'uiLang', 'hoverTranslate'], (data) => {
    settings = { ...data };
    populateLanguageSelect(el.targetLanguage, data.targetLangCode || 'vi');
    el.themeToggle.checked = data.uiTheme === 'dark';
    applyTheme(data.uiTheme || 'light');
    el.langToggle.checked = data.uiLang === 'en';
    applyUiLanguage(data.uiLang || 'vi');
    el.hoverTranslateToggle.checked = Boolean(data.hoverTranslate);
  });
}

function bindSettingsForm() {
  el.themeToggle.addEventListener('change', (e) => {
    settings.uiTheme = e.target.checked ? 'dark' : 'light';
    applyTheme(settings.uiTheme);
  });
  el.langToggle.addEventListener('change', (e) => {
    settings.uiLang = e.target.checked ? 'en' : 'vi';
    applyUiLanguage(settings.uiLang);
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
function bindSiteBlockToggle() {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs[0];
    if (!tab) return;
    currentTabId = tab.id;
    try {
      currentSite = new URL(tab.url).hostname;
    } catch (_error) {
      currentSite = null;
    }
    if (!currentSite) return;

    chrome.storage.sync.get(['blockedSites'], (data) => {
      const blockedSites = data.blockedSites || [];
      el.blockHoverTranslate.checked = blockedSites.includes(currentSite);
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
  });
}

// Opens the side panel text translator. sidePanel.open must run inside the
// click handler (user gesture); the tab id was read at popup load for that.
function bindSidePanelLaunch() {
  const supported = Boolean(chrome.sidePanel && typeof chrome.sidePanel.open === 'function');
  if (!supported) {
    el.openSidePanel.disabled = true;
    el.sidePanelHint.classList.remove('hidden');
    return;
  }
  el.openSidePanel.addEventListener('click', () => {
    const target = currentTabId !== null ? { tabId: currentTabId } : { windowId: chrome.windows.WINDOW_ID_CURRENT };
    chrome.sidePanel.open(target).then(() => window.close()).catch((error) => {
      console.error('sidePanel.open failed:', error);
      el.sidePanelHint.classList.remove('hidden');
    });
  });
}

loadSettings();
bindSettingsForm();
bindSiteBlockToggle();
bindSidePanelLaunch();
