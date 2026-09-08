// Reaches the page-translation controller in a tab. Tabs that were open
// before the extension was installed or updated have no content scripts yet;
// with the activeTab grant from the toolbar click the scripts are injected on
// demand instead of asking the user to reload. `api` is chrome (injectable for tests).
const PROBE = { action: 'pageTranslation:detectLanguage' };

export function isInjectableUrl(url) {
  return /^(https?|file):/.test(url || '');
}

function contentScriptFiles(api) {
  const manifest = api.runtime.getManifest();
  const entry = (manifest.content_scripts || []).find((cs) => Array.isArray(cs.js) && cs.js.length > 0);
  return entry ? entry.js : [];
}

async function probe(api, tabId) {
  return api.tabs.sendMessage(tabId, PROBE, { frameId: 0 });
}

// Resolves with the detection reply, or throws with code NO_CONTENT_SCRIPT
// when the page cannot run our scripts even after an injection attempt.
export async function reachPageTranslation({ api, tabId, url }) {
  try {
    return await probe(api, tabId);
  } catch (firstError) {
    if (!isInjectableUrl(url)) throw Object.assign(new Error(firstError.message), { code: 'NO_CONTENT_SCRIPT' });
  }
  try {
    await api.scripting.executeScript({ target: { tabId, allFrames: true }, files: contentScriptFiles(api) });
    return await probe(api, tabId);
  } catch (error) {
    throw Object.assign(new Error(error.message), { code: 'NO_CONTENT_SCRIPT' });
  }
}
