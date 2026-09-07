// Select translate: after the user highlights text, show a small icon under
// the selection; clicking it turns the icon into a spinner and asks the
// service worker to translate the selection with the AI backend.
(function (ns) {
  const ICON_ID = ns.UI_IDS.SELECT_ICON;
  const SELECTION_SETTLE_MS = 50; // let the browser finalize the selection before reading it

  function createIconElement(rect) {
    const icon = document.createElement('div');
    icon.id = ICON_ID;
    icon.style.position = 'absolute';
    icon.style.left = `${window.scrollX + rect.left + rect.width / 2 - 14}px`;
    icon.style.top = `${window.scrollY + rect.bottom + 5}px`;
    icon.style.width = '26px';
    icon.style.height = '26px';
    icon.style.cursor = 'pointer';
    icon.style.transition = 'transform 0.2s ease, opacity 0.15s ease';
    icon.style.zIndex = '2147483647';
    icon.style.opacity = '0.8';
    icon.style.backgroundImage = `url(${chrome.runtime.getURL('icon.png')})`;
    icon.style.backgroundSize = 'cover';
    icon.style.backgroundPosition = 'center';
    return icon;
  }

  function selectionPosition(rect) {
    return {
      left: window.scrollX + rect.left,
      top: window.scrollY + rect.top,
      bottom: window.scrollY + rect.bottom,
      right: window.scrollX + rect.right,
      width: rect.width,
      height: rect.height,
    };
  }

  document.addEventListener('mouseup', (e) => {
    setTimeout(() => {
      if (ns.state.translationInProgress) return;

      const selection = window.getSelection();
      const selectedText = selection.toString().trim();

      const selectionInUI =
        ns.isWithinTranslationUI(e.target) ||
        ns.isWithinTranslationUI(selection.anchorNode) ||
        ns.isWithinTranslationUI(selection.focusNode);
      if (selectionInUI) return;

      if (selection.isCollapsed || selectedText.length === 0) return;

      // Replace any previous icon; the spinner state is protected by translationInProgress above
      const oldIcon = document.getElementById(ICON_ID);
      if (oldIcon) oldIcon.remove();

      const rect = selection.getRangeAt(0).getBoundingClientRect();
      const icon = createIconElement(rect);
      document.documentElement.appendChild(icon);
      requestAnimationFrame(() => {
        icon.style.opacity = '1';
      });

      icon.addEventListener('click', (clickEvent) => {
        clickEvent.stopPropagation();
        if (ns.state.translationInProgress) return;
        ns.state.translationInProgress = true;

        const position = selectionPosition(rect);

        icon.innerHTML = '';
        icon.style.backgroundImage = 'none';
        ns.ensureSpinnerStyles();
        icon.appendChild(ns.createSpinnerElement());

        chrome.runtime.sendMessage({ action: 'translate', text: selectedText, position });
      });

      icon.addEventListener('mouseover', () => {
        if (!ns.state.translationInProgress) icon.style.transform = 'scale(1.15)';
      });
      icon.addEventListener('mouseout', () => {
        icon.style.transform = 'scale(1)';
      });

      // Dismiss the (idle) icon on the next mousedown anywhere else
      const handleOutsideClick = (outsideClickEvent) => {
        const clickedIcon = outsideClickEvent.target === icon;
        const iconExists = document.getElementById(ICON_ID) === icon;
        if (iconExists && !clickedIcon) {
          if (!ns.state.translationInProgress) {
            icon.style.opacity = '0';
            setTimeout(() => icon.remove(), 200);
          }
          document.removeEventListener('mousedown', handleOutsideClick, true);
        } else if (!iconExists) {
          document.removeEventListener('mousedown', handleOutsideClick, true);
        }
      };
      document.addEventListener('mousedown', handleOutsideClick, { capture: true, once: false });
    }, SELECTION_SETTLE_MS);
  });
})(globalThis.AITranslator);
