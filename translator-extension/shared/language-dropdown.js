// Searchable language picker shared by the popup, the options page and the
// side panel. Renders into a host element and only touches that element's
// document, so it also runs under jsdom. The panel is fixed-positioned and
// sized to the viewport, which keeps it inside the 320px popup window.
const CHEVRON_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>';
const CHECK_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5L20 7" /></svg>';
const PANEL_MAX_HEIGHT = 300;
const PANEL_MIN_WIDTH = 240;
const PANEL_GAP = 6;
const SEARCH_BLOCK_HEIGHT = 56; // search box + paddings, subtracted from the list height

// Case- and diacritic-insensitive text for matching ("viet" finds "Tiếng Việt").
function fold(text) {
  return String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
}

export function createLanguageDropdown(host, { languages: initialLanguages, value = null, strings = {}, onChange = () => {} }) {
  let languages = initialLanguages.slice();
  const doc = host.ownerDocument;
  const win = doc.defaultView;
  const make = (tag, className) => {
    const element = doc.createElement(tag);
    element.className = className;
    return element;
  };

  let current = languages.some((l) => l.code === value) ? value : languages[0].code;
  let visible = languages.slice();
  let activeIndex = -1;
  let isOpen = false;

  host.classList.add('lang-dropdown');
  host.textContent = '';
  const trigger = make('button', 'lang-dropdown-trigger');
  trigger.type = 'button';
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  const label = make('span', 'lang-dropdown-label');
  trigger.append(label);
  trigger.insertAdjacentHTML('beforeend', CHEVRON_SVG);

  const panel = make('div', 'lang-dropdown-panel');
  panel.hidden = true;
  const search = make('input', 'lang-dropdown-search');
  search.type = 'search';
  search.autocomplete = 'off';
  const list = make('ul', 'lang-dropdown-list');
  list.setAttribute('role', 'listbox');
  const empty = make('div', 'lang-dropdown-empty');
  empty.hidden = true;
  panel.append(search, list, empty);
  host.append(trigger, panel);

  const items = new Map();
  for (const language of languages) {
    const item = make('li', 'lang-dropdown-option');
    item.setAttribute('role', 'option');
    item.dataset.code = language.code;
    item.innerHTML = `<span></span>${CHECK_SVG}`;
    item.firstChild.textContent = language.label;
    item.addEventListener('mousedown', (event) => event.preventDefault()); // keep focus in the search box
    item.addEventListener('click', () => select(language.code));
    list.append(item);
    items.set(language.code, item);
  }

  function setStrings(next) {
    search.placeholder = next.search || '';
    search.setAttribute('aria-label', next.search || '');
    empty.textContent = next.noResults || '';
  }

  function renderLabel() {
    const language = languages.find((l) => l.code === current);
    label.textContent = language ? language.shortLabel || language.label : ''; // the closed control has little room
    for (const [code, item] of items) item.setAttribute('aria-selected', String(code === current));
  }

  function setActive(index) {
    activeIndex = index;
    visible.forEach((language, i) => items.get(language.code).classList.toggle('is-active', i === index));
    const active = visible[index];
    if (active && typeof items.get(active.code).scrollIntoView === 'function') {
      items.get(active.code).scrollIntoView({ block: 'nearest' });
    }
  }

  function filter(query) {
    const needle = fold(query.trim());
    visible = languages.filter((l) => !needle || fold(l.label).includes(needle) || fold(l.name).includes(needle) || fold(l.code).includes(needle));
    for (const [code, item] of items) item.hidden = !visible.some((l) => l.code === code);
    empty.hidden = visible.length > 0;
    setActive(Math.max(0, visible.findIndex((l) => l.code === current)));
  }

  function place() {
    const rect = trigger.getBoundingClientRect();
    const viewportWidth = win.innerWidth || doc.documentElement.clientWidth;
    const viewportHeight = win.innerHeight || doc.documentElement.clientHeight;
    const width = Math.min(Math.max(rect.width, PANEL_MIN_WIDTH), viewportWidth - 16);
    const left = Math.max(8, Math.min(rect.left, viewportWidth - width - 8));
    const below = viewportHeight - rect.bottom - PANEL_GAP;
    const above = rect.top - PANEL_GAP;
    const openUp = below < 180 && above > below;
    const maxHeight = Math.max(140, Math.min(PANEL_MAX_HEIGHT, (openUp ? above : below) - 4));
    panel.style.left = `${left}px`;
    panel.style.width = `${width}px`;
    panel.style.maxHeight = `${maxHeight}px`;
    panel.style.top = openUp ? '' : `${rect.bottom + PANEL_GAP}px`;
    panel.style.bottom = openUp ? `${viewportHeight - rect.top + PANEL_GAP}px` : '';
    list.style.maxHeight = `${maxHeight - SEARCH_BLOCK_HEIGHT}px`;
  }

  function onOutsideMouseDown(event) {
    if (!host.contains(event.target)) close();
  }

  // The popup window resizes itself and pages scroll under the panel; follow
  // the trigger instead of closing (Chrome fires resize on the popup as soon
  // as the panel opens).
  function reposition(event) {
    if (isOpen && !(event && panel.contains(event.target))) place();
  }

  function open() {
    if (isOpen) return;
    isOpen = true;
    search.value = '';
    filter('');
    panel.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    place();
    search.focus();
    doc.addEventListener('mousedown', onOutsideMouseDown, true);
    win.addEventListener('resize', reposition);
    win.addEventListener('scroll', reposition, true);
  }

  function close({ refocus = false } = {}) {
    if (!isOpen) return;
    isOpen = false;
    panel.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    doc.removeEventListener('mousedown', onOutsideMouseDown, true);
    win.removeEventListener('resize', reposition);
    win.removeEventListener('scroll', reposition, true);
    if (refocus) trigger.focus();
  }

  function select(code) {
    const changed = code !== current;
    current = code;
    renderLabel();
    close({ refocus: true });
    if (changed) onChange(code);
  }

  trigger.addEventListener('click', () => (isOpen ? close() : open()));
  trigger.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      open();
    }
  });
  search.addEventListener('input', () => filter(search.value));
  search.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (visible.length === 0) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((activeIndex + step + visible.length) % visible.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (visible[activeIndex]) select(visible[activeIndex].code);
    } else if (event.key === 'Escape' || event.key === 'Tab') {
      close({ refocus: event.key === 'Escape' });
    }
  });

  setStrings(strings);
  renderLabel();

  // Swaps labels (same codes) when the interface language changes.
  function setLanguages(next) {
    languages = next.filter((l) => items.has(l.code));
    for (const language of languages) items.get(language.code).firstChild.textContent = language.label;
    renderLabel();
  }

  return {
    setLanguages,
    get value() {
      return current;
    },
    set value(code) {
      if (!languages.some((l) => l.code === code)) return;
      current = code;
      renderLabel();
    },
    setStrings,
    close,
  };
}
