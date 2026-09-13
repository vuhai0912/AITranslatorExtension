// Notices when a web app changes screen without loading a new document
// (Gmail's #inbox -> #inbox/FMfcg..., a pushState router), so translation can
// stop with the view it belonged to. A hash change that only jumps to an
// anchor on the same page, or a bare "#" link, is not a new screen; neither is
// a rewrite of the current history entry (replaceState: filters, tracking
// parameters, scroll bookkeeping) when the Navigation API can tell.
// Events answer at once; a slow URL poll is the backstop for routers whose
// history calls reach no event this isolated world can hear.
(function (ns) {
  const pt = ns.pageTranslation = ns.pageTranslation || {};
  const POLL_MS = 1000;

  function splitFragment(url) {
    const index = url.indexOf('#');
    return index < 0 ? [url, ''] : [url.slice(0, index), url.slice(index + 1)];
  }

  function decodeFragment(fragment) {
    try {
      return decodeURIComponent(fragment);
    } catch (_error) {
      return fragment;
    }
  }

  pt.isSameScreenUrlChange = function isSameScreenUrlChange(fromUrl, toUrl, doc) {
    const [fromBase] = splitFragment(String(fromUrl || ''));
    const [toBase, rawFragment] = splitFragment(String(toUrl || ''));
    if (fromBase !== toBase) return false;
    if (!rawFragment || rawFragment.toLowerCase() === 'top') return true;
    if (!doc) return false;
    const fragment = decodeFragment(rawFragment);
    if (doc.getElementById(fragment)) return true;
    return [...doc.getElementsByName(fragment)].some((element) => element.tagName === 'A');
  };

  pt.createPageNavigationWatcher = function createPageNavigationWatcher({
    win = globalThis.window,
    onNavigate,
    pollMs = POLL_MS,
  } = {}) {
    const navigation = win && win.navigation && typeof win.navigation.addEventListener === 'function' ? win.navigation : null;
    let lastUrl = '';
    let timer = null;
    let watching = false;

    function check() {
      if (!watching) return;
      const url = win.location.href;
      if (url === lastUrl) return;
      const from = lastUrl;
      lastUrl = url;
      if (pt.isSameScreenUrlChange(from, url, win.document)) return;
      onNavigate({ from, to: url });
    }

    function handleEntryChange(event) {
      if (event && event.navigationType === 'replace') {
        lastUrl = win.location.href;
        return;
      }
      check();
    }

    function start() {
      if (watching) return;
      watching = true;
      lastUrl = win.location.href;
      win.addEventListener('hashchange', check);
      win.addEventListener('popstate', check);
      if (navigation) navigation.addEventListener('currententrychange', handleEntryChange);
      timer = setInterval(check, pollMs);
    }

    function stop() {
      if (!watching) return;
      watching = false;
      win.removeEventListener('hashchange', check);
      win.removeEventListener('popstate', check);
      if (navigation) navigation.removeEventListener('currententrychange', handleEntryChange);
      clearInterval(timer);
      timer = null;
    }

    return { start, stop };
  };
})(globalThis.AITranslator);
