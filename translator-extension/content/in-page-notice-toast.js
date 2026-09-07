// Small non-blocking notice in the page corner (rate limit hit, server
// unreachable...). Text arrives already localized from the service worker.
(function (ns) {
  const TOAST_ID = 'ait-notice-toast';
  const DEFAULT_DURATION_MS = 5000;
  let hideTimer = null;

  function hide() {
    const toast = document.getElementById(TOAST_ID);
    if (!toast) return;
    toast.style.opacity = '0';
    toast.hidden = true;
  }

  function ensureElement() {
    let toast = document.getElementById(TOAST_ID);
    if (toast) return toast;
    toast = document.createElement('div');
    toast.id = TOAST_ID;
    toast.setAttribute('data-ait-ignore', '');
    toast.setAttribute('translate', 'no');
    toast.setAttribute('role', 'status');
    Object.assign(toast.style, {
      position: 'fixed',
      right: '16px',
      bottom: '16px',
      maxWidth: '320px',
      padding: '10px 14px',
      background: '#0f172a',
      color: '#f8fafc',
      font: '13px/1.45 Inter, "Segoe UI", system-ui, sans-serif',
      borderLeft: '3px solid #818cf8',
      borderRadius: '10px',
      boxShadow: '0 10px 30px rgba(2, 6, 23, 0.35)',
      zIndex: '2147483647',
      cursor: 'pointer',
      transition: 'opacity 0.2s ease',
      opacity: '0',
    });
    toast.addEventListener('click', hide);
    (document.body || document.documentElement).appendChild(toast);
    return toast;
  }

  ns.showInPageNotice = function showInPageNotice(message, { durationMs = DEFAULT_DURATION_MS } = {}) {
    if (!message) return;
    const toast = ensureElement();
    toast.textContent = message;
    toast.hidden = false;
    requestAnimationFrame(() => {
      toast.style.opacity = '1';
    });
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hide, durationMs);
  };

  ns.hideInPageNotice = hide;
})(globalThis.AITranslator);
