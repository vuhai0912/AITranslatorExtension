// Positions the fixed-positioned picker panel next to its trigger so it stays
// inside the viewport, which also keeps it inside the 320px popup window.
// The panel opens upward when there is more room above than below.
const PANEL_MAX_HEIGHT = 300;
const PANEL_MIN_WIDTH = 240;
const PANEL_GAP = 6;
const VIEWPORT_MARGIN = 8;
const MIN_ROOM_BELOW = 180;
const SEARCH_BLOCK_HEIGHT = 56; // search box + paddings, subtracted from the list height

export function placePanel({ trigger, panel, list, win, doc }) {
  const rect = trigger.getBoundingClientRect();
  const viewportWidth = win.innerWidth || doc.documentElement.clientWidth;
  const viewportHeight = win.innerHeight || doc.documentElement.clientHeight;
  const width = Math.min(Math.max(rect.width, PANEL_MIN_WIDTH), viewportWidth - 2 * VIEWPORT_MARGIN);
  const left = Math.max(VIEWPORT_MARGIN, Math.min(rect.left, viewportWidth - width - VIEWPORT_MARGIN));
  const below = viewportHeight - rect.bottom - PANEL_GAP;
  const above = rect.top - PANEL_GAP;
  const openUp = below < MIN_ROOM_BELOW && above > below;
  const maxHeight = Math.max(140, Math.min(PANEL_MAX_HEIGHT, (openUp ? above : below) - 4));
  panel.style.left = `${left}px`;
  panel.style.width = `${width}px`;
  panel.style.maxHeight = `${maxHeight}px`;
  panel.style.top = openUp ? '' : `${rect.bottom + PANEL_GAP}px`;
  panel.style.bottom = openUp ? `${viewportHeight - rect.top + PANEL_GAP}px` : '';
  list.style.maxHeight = `${maxHeight - SEARCH_BLOCK_HEIGHT}px`;
}
