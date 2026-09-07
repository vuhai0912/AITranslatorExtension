// DOM + positioning for the hover-translate tooltip. Pure view: it knows
// nothing about translation, only how to show text near the cursor.
(function (ns) {
  const TOOLTIP_ID = ns.UI_IDS.HOVER_TOOLTIP;
  const ARROW_ID = 'tooltip-arrow';
  const TOOLTIP_BG = '#eef2ff';

  const TOOLTIP_CSS = `
    #${TOOLTIP_ID} {
        position: absolute;
        background: ${TOOLTIP_BG};
        color: #212121;
        font-family: Arial, sans-serif;
        font-size: 14px;
        line-height: 1.4;
        max-width: 200px;
        word-wrap: break-word;
        padding: 5px 8px;
        border-radius: 6px;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
        text-align: center;
        z-index: 100000300;
        opacity: 0;
        transition: opacity 0.15s ease-in-out;
        pointer-events: none;
    }
    #${ARROW_ID} {
        position: absolute;
        bottom: -8px;
        left: 50%;
        transform: translateX(-50%);
        width: 0;
        height: 0;
        border-left: 6px solid transparent;
        border-right: 6px solid transparent;
        border-top: 8px solid ${TOOLTIP_BG};
        pointer-events: none;
        margin-bottom: 2px;
    }
  `;

  function pointArrow(arrow, direction) {
    if (!arrow) return;
    if (direction === 'up') {
      // Tooltip sits below the cursor: arrow on top edge pointing up
      arrow.style.top = '-6px';
      arrow.style.bottom = 'auto';
      arrow.style.borderTop = 'none';
      arrow.style.borderBottom = `6px solid ${TOOLTIP_BG}`;
      arrow.style.marginTop = '2px';
      arrow.style.marginBottom = '0';
    } else {
      // Default: tooltip above the cursor, arrow on bottom edge pointing down
      arrow.style.bottom = '-6px';
      arrow.style.top = 'auto';
      arrow.style.borderBottom = 'none';
      arrow.style.borderTop = `6px solid ${TOOLTIP_BG}`;
      arrow.style.marginBottom = '2px';
      arrow.style.marginTop = '0';
    }
  }

  ns.createHoverTooltip = function createHoverTooltip() {
    let tooltip = null;
    let visible = false;

    const style = document.createElement('style');
    style.textContent = TOOLTIP_CSS;
    (document.head || document.documentElement).appendChild(style);

    function updatePosition(event) {
      if (!tooltip) return;
      requestAnimationFrame(() => {
        const tooltipWidth = tooltip.offsetWidth;
        const tooltipHeight = tooltip.offsetHeight;
        const offsetY = 14;
        const arrow = tooltip.querySelector(`#${ARROW_ID}`);

        let posX = event.pageX - tooltipWidth / 2;
        let posY = event.pageY - tooltipHeight - offsetY;

        if (posY < window.scrollY) {
          // Would overflow the top edge: show below the cursor instead
          posY = event.pageY + offsetY + 8;
          pointArrow(arrow, 'up');
        } else {
          pointArrow(arrow, 'down');
        }

        if (posX < window.scrollX) {
          posX = window.scrollX + 5;
        }
        if (posX + tooltipWidth > window.scrollX + window.innerWidth) {
          posX = window.scrollX + window.innerWidth - tooltipWidth - 5;
        }

        tooltip.style.left = `${posX}px`;
        tooltip.style.top = `${posY}px`;
      });
    }

    function show(event, translatedText) {
      if (!tooltip) {
        tooltip = document.createElement('div');
        tooltip.id = TOOLTIP_ID;
        tooltip.innerHTML = `<span id="tooltip-text"></span><div id="${ARROW_ID}"></div>`;
        document.body.appendChild(tooltip);
      }
      tooltip.querySelector('#tooltip-text').textContent = translatedText;
      updatePosition(event);
      setTimeout(() => {
        tooltip.style.opacity = '1';
        visible = true;
      }, 10);
    }

    // Returns true when a visible tooltip was hidden (callers reset hover state only then).
    function hide() {
      if (tooltip && visible) {
        tooltip.style.opacity = '0';
        visible = false;
        return true;
      }
      return false;
    }

    return { show, hide, updatePosition, isVisible: () => visible };
  };
})(globalThis.AITranslator);
