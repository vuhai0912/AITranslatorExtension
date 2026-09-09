import { applyTheme, applyInterfaceLanguage } from './shared/ui-theme-and-language.js';
import { createChromeSettingsStore } from './shared/settings-store.js';
import { bindPageTranslationControls } from './popup-page-translation-controls.js';

// The popup only holds actions for the current tab: translate the page and
// mute hover lookup on this site. Global preferences live in options.html.
// Every change is saved as soon as it is made.
const store = createChromeSettingsStore();
let t = null; // translator for the current interface language

// Short screens (laptops with display scaling) leave little room under the
// toolbar, and Chrome clips a popup taller than that; tighter spacing keeps
// the whole popup visible there. screen.availHeight is in CSS px, so
// scaling is already accounted for.
const COMPACT_SCREEN_MAX_HEIGHT = 760;
document.documentElement.classList.toggle('compact', window.screen.availHeight < COMPACT_SCREEN_MAX_HEIGHT);

const el = {
  blockHoverTranslate: document.getElementById('blockHoverTranslate'),
  hoverOffHint: document.getElementById('hoverOffHint'),
  openSidePanel: document.getElementById('openSidePanel'),
  openOptions: document.getElementById('openOptions'),
  sidePanelHint: document.getElementById('sidePanelHint'),
};

function queryActiveTab() {
  return new Promise((resolve) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => resolve(tabs[0] || null));
  });
}

function hostnameOf(tab) {
  try {
    return tab && tab.url ? new URL(tab.url).hostname : null;
  } catch (_error) {
    return null;
  }
}

// Per-site hover mute. The content script reads the list when the page
// loads, so the tab is reloaded to apply the change.
function bindSiteHoverSwitch(tab, settings) {
  const hostname = hostnameOf(tab);
  el.blockHoverTranslate.checked = Boolean(hostname) && settings.blockedSites.includes(hostname);
  el.blockHoverTranslate.disabled = !hostname || !settings.hoverTranslate;
  el.hoverOffHint.classList.toggle('hidden', settings.hoverTranslate);
  if (!hostname) return;
  el.blockHoverTranslate.addEventListener('change', async (event) => {
    await store.setSiteBlocked(hostname, event.target.checked);
    chrome.tabs.reload(tab.id);
  });
}

// sidePanel.open must run inside the click handler (user gesture); the tab
// was read at popup load for that.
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

function bindOptionsLaunch() {
  el.openOptions.addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
    window.close();
  });
}

const [tab, settings] = await Promise.all([queryActiveTab(), store.load()]);
applyTheme(settings.uiTheme);
t = await applyInterfaceLanguage(settings.uiLang);

const pageControls = bindPageTranslationControls({ tab, store, settings, getT: () => t });
bindSiteHoverSwitch(tab, settings);
bindSidePanelLaunch(tab);
bindOptionsLaunch();

// Preferences changed elsewhere (options page in another window) while the popup is open.
store.onChange(async (patch) => {
  if (patch.uiTheme) applyTheme(patch.uiTheme);
  if (patch.uiLang) {
    t = await applyInterfaceLanguage(patch.uiLang);
    pageControls.render();
  }
});
