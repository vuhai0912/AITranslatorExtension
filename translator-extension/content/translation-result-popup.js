// Result popup shown after a selection / context-menu translation, plus
// removal of the select icon (spinner) once the request finishes.
(function (ns) {
  const POPUP_ID = ns.UI_IDS.RESULT_POPUP;
  const ICON_ID = ns.UI_IDS.SELECT_ICON;
  const POPUP_FADE_MS = 300;

  const SCROLLBAR_CSS = `
    .translation-content-container::-webkit-scrollbar { width: 8px; }
    .translation-content-container::-webkit-scrollbar-track { background: #f1f5f9; border-radius: 8px; }
    .translation-content-container::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 8px; }
    .translation-content-container::-webkit-scrollbar-thumb:hover { background: #4f46e5; }
  `;
  let scrollbarStyleInjected = false;

  function ensureScrollbarStyles() {
    if (scrollbarStyleInjected) return;
    const style = document.createElement('style');
    style.textContent = SCROLLBAR_CSS;
    (document.head || document.documentElement).appendChild(style);
    scrollbarStyleInjected = true;
  }

  // Fades out and removes the select icon / spinner if present.
  ns.removeTranslateIcon = function removeTranslateIcon() {
    const icon = document.getElementById(ICON_ID);
    if (!icon) return;
    icon.style.transition = 'opacity 0.15s ease-out';
    icon.style.opacity = '0';
    setTimeout(() => icon.remove(), 150);
  };

  // Context-menu translations may arrive without a stored position: anchor to
  // the current selection, or to the top-left of the viewport as a last resort.
  function resolvePosition(position) {
    if (position && typeof position.left === 'number' && typeof position.bottom === 'number') return position;
    const selection = window.getSelection();
    if (selection && selection.rangeCount > 0) {
      const rect = selection.getRangeAt(0).getBoundingClientRect();
      if (rect.width || rect.height) {
        return {
          left: window.scrollX + rect.left, top: window.scrollY + rect.top,
          bottom: window.scrollY + rect.bottom, right: window.scrollX + rect.right,
          width: rect.width, height: rect.height,
        };
      }
    }
    return { left: window.scrollX + 20, top: window.scrollY + 20, bottom: window.scrollY + 20, right: 0, width: 0, height: 0 };
  }

  function applyPopupStyles({ container, header, title, closeButton, contentContainer, content, position }) {
    const dark = ns.state.currentTheme === 'dark';
    Object.assign(container.style, {
      position: 'absolute', left: `${position.left}px`, top: `${position.bottom + 10}px`,
      minWidth: '300px', maxWidth: '600px',
      backgroundColor: dark ? '#0f172a' : 'white', color: dark ? '#e2e8f0' : '#1e293b',
      fontFamily: "'Inter', 'Segoe UI Variable', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, system-ui, sans-serif",
      fontSize: '16px', lineHeight: '1.5', padding: '0', borderRadius: '12px',
      boxShadow: '0 10px 40px rgba(2, 6, 23, 0.18)', zIndex: '10000',
      transition: 'opacity 0.3s ease, transform 0.3s ease', opacity: '0', transform: 'scale(0.95)', overflow: 'hidden',
    });
    Object.assign(header.style, {
      padding: '12px 16px', background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)', color: 'white',
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      borderBottom: '1px solid rgba(0, 0, 0, 0.06)', flexShrink: '0',
    });
    Object.assign(title.style, { display: 'flex', alignItems: 'center', fontWeight: 'bold', fontSize: '14px', whiteSpace: 'nowrap' });
    const logo = title.querySelector('.translation-logo');
    if (logo) {
      Object.assign(logo.style, { width: '18px', height: '18px', marginRight: '8px', backgroundColor: 'white', borderRadius: '50%', padding: '2px' });
    }
    Object.assign(closeButton.style, {
      background: 'none', border: 'none', color: 'white', fontSize: '20px', cursor: 'pointer', padding: '0 5px',
      lineHeight: '1', fontWeight: 'bold', display: 'flex', alignItems: 'center', justifyContent: 'center',
      width: '24px', height: '24px', borderRadius: '50%', transition: 'background-color 0.2s',
    });
    Object.assign(contentContainer.style, { maxHeight: '250px', overflowY: 'auto', overflowX: 'hidden', padding: '15px' });
    Object.assign(content.style, { fontSize: '16px', wordBreak: 'break-word', whiteSpace: 'pre-wrap', fontWeight: '400' });
  }

  function keepInsideViewport(container, position) {
    const rect = container.getBoundingClientRect();
    if (rect.right > window.innerWidth) {
      container.style.left = `${Math.max(0, window.innerWidth - rect.width - 20)}px`;
    }
    if (rect.bottom > window.innerHeight) {
      container.style.top = `${position.top - rect.height - 10}px`;
    }
  }

  function fadeOutAndRemove(container) {
    container.style.opacity = '0';
    container.style.transform = 'scale(0.95)';
    setTimeout(() => container.remove(), POPUP_FADE_MS);
  }

  ns.showTranslationResult = function showTranslationResult(message) {
    const previous = document.getElementById(POPUP_ID);
    if (previous) previous.remove();
    ns.removeTranslateIcon();

    const position = resolvePosition(message.position);

    const container = document.createElement('div');
    container.id = POPUP_ID;

    const header = document.createElement('div');
    header.className = 'translation-header';

    const title = document.createElement('div');
    title.className = 'translation-title';
    title.innerHTML = `<img src="${chrome.runtime.getURL('icon.png')}" class="translation-logo"> AI Translation`;

    const closeButton = document.createElement('button');
    closeButton.className = 'translation-close';
    closeButton.innerHTML = '&times;';
    closeButton.addEventListener('click', () => {
      fadeOutAndRemove(container);
      ns.state.translationInProgress = false;
    });

    header.appendChild(title);
    header.appendChild(closeButton);
    container.appendChild(header);

    const contentContainer = document.createElement('div');
    contentContainer.className = 'translation-content-container';
    const content = document.createElement('div');
    content.className = 'translation-content';
    content.textContent = message.translation;
    contentContainer.appendChild(content);
    container.appendChild(contentContainer);

    applyPopupStyles({ container, header, title, closeButton, contentContainer, content, position });
    ensureScrollbarStyles();
    document.body.appendChild(container);

    setTimeout(() => {
      container.style.opacity = '1';
      container.style.transform = 'scale(1)';
      ns.state.translationInProgress = false; // popup shown: allow a new selection
    }, 10);

    document.addEventListener('mousedown', (clickEvent) => {
      if (clickEvent.target !== container && !container.contains(clickEvent.target)) {
        fadeOutAndRemove(container);
      }
    }, { once: true });

    keepInsideViewport(container, position);
  };
})(globalThis.AITranslator);
