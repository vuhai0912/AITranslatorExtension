import { placePanel } from './language-dropdown-panel-placement.js';

// Searchable language picker shared by the popup, the options page and the
// side panel. Renders into a host element and only touches that element's
// document, so it also runs under jsdom. Assistive technology sees a button
// that opens a combobox (the search box) driving a listbox.
const CHEVRON_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>';
const CHECK_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5L20 7" /></svg>';
let instanceCounter = 0;

// Case- and diacritic-insensitive text for matching ("viet" finds "Tiếng Việt").
function fold(text) {
  return String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
}

// icons: show each entry's `flag` image (side panel); entries without one get no image.
export function createLanguageDropdown(host, { languages: initialLanguages, value = null, strings = {}, labelledBy = null, icons = false, onChange = () => {} }) {
  const doc = host.ownerDocument;
  const win = doc.defaultView;
  const idBase = host.id || `lang-dropdown-${(instanceCounter += 1)}`;
  const make = (tag, className) => {
    const element = doc.createElement(tag);
    element.className = className;
    return element;
  };

  let languages = initialLanguages.slice();
  let current = languages.some((l) => l.code === value) ? value : languages[0].code;
  let visible = languages.slice();
  let activeIndex = -1;
  let isOpen = false;

  host.classList.add('lang-dropdown');
  host.textContent = '';
  const trigger = make('button', 'lang-dropdown-trigger');
  trigger.type = 'button';
  trigger.id = `${idBase}-trigger`;
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  if (labelledBy) trigger.setAttribute('aria-labelledby', `${labelledBy} ${trigger.id}`);
  const flagImage = (language) => {
    const image = make('img', 'lang-dropdown-flag');
    image.alt = '';
    if (language && language.flag) image.src = language.flag;
    else image.hidden = true;
    return image;
  };
  const triggerFlag = icons ? flagImage(null) : null;
  if (triggerFlag) trigger.append(triggerFlag);
  const label = make('span', 'lang-dropdown-label');
  trigger.append(label);
  trigger.insertAdjacentHTML('beforeend', CHEVRON_SVG);

  const panel = make('div', 'lang-dropdown-panel');
  panel.hidden = true;
  const list = make('ul', 'lang-dropdown-list');
  list.id = `${idBase}-listbox`;
  list.setAttribute('role', 'listbox');
  if (labelledBy) list.setAttribute('aria-labelledby', labelledBy);
  const search = make('input', 'lang-dropdown-search');
  search.type = 'search';
  search.autocomplete = 'off';
  search.setAttribute('role', 'combobox');
  search.setAttribute('aria-autocomplete', 'list');
  search.setAttribute('aria-controls', list.id);
  search.setAttribute('aria-expanded', 'true');
  const empty = make('div', 'lang-dropdown-empty');
  empty.hidden = true;
  panel.append(search, list, empty);
  host.append(trigger, panel);

  const items = new Map();
  const labels = new Map(); // code -> the option's text span
  for (const language of languages) {
    const item = make('li', 'lang-dropdown-option');
    item.id = `${idBase}-option-${language.code}`;
    item.setAttribute('role', 'option');
    item.dataset.code = language.code;
    item.innerHTML = `<span></span>${CHECK_SVG}`;
    if (icons) item.prepend(flagImage(language));
    const text = item.querySelector('span');
    text.textContent = language.label;
    labels.set(language.code, text);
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
    if (triggerFlag) {
      triggerFlag.hidden = !(language && language.flag);
      if (language && language.flag) triggerFlag.src = language.flag;
      else triggerFlag.removeAttribute('src');
    }
    for (const [code, item] of items) item.setAttribute('aria-selected', String(code === current));
  }

  function setActive(index) {
    activeIndex = index;
    visible.forEach((language, i) => items.get(language.code).classList.toggle('is-active', i === index));
    const active = visible[index];
    if (!active) {
      search.removeAttribute('aria-activedescendant');
      return;
    }
    const item = items.get(active.code);
    search.setAttribute('aria-activedescendant', item.id);
    if (!panel.hidden && typeof item.scrollIntoView === 'function') item.scrollIntoView({ block: 'nearest' });
  }

  function filter(query) {
    const needle = fold(query.trim());
    visible = languages.filter((l) => !needle || fold(l.label).includes(needle) || fold(l.name).includes(needle) || fold(l.code).includes(needle));
    for (const [code, item] of items) item.hidden = !visible.some((l) => l.code === code);
    empty.hidden = visible.length > 0;
    setActive(Math.max(0, visible.findIndex((l) => l.code === current)));
  }

  function onOutsideMouseDown(event) {
    if (!host.contains(event.target)) close();
  }

  // The popup window resizes itself and pages scroll under the panel; follow
  // the trigger instead of closing (Chrome fires resize on the popup as soon
  // as the panel opens).
  function reposition(event) {
    if (isOpen && !(event && panel.contains(event.target))) placePanel({ trigger, panel, list, win, doc });
  }

  function open() {
    if (isOpen) return;
    isOpen = true;
    search.value = '';
    panel.hidden = false; // before filter(): scrollIntoView needs a laid-out list
    trigger.setAttribute('aria-expanded', 'true');
    placePanel({ trigger, panel, list, win, doc });
    filter('');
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

  // Swaps labels (same codes) when the interface language changes.
  function setLanguages(next) {
    languages = next.filter((l) => items.has(l.code));
    for (const language of languages) labels.get(language.code).textContent = language.label;
    renderLabel();
  }

  setStrings(strings);
  renderLabel();

  return {
    setLanguages,
    setStrings,
    close,
    get value() {
      return current;
    },
    set value(code) {
      if (!languages.some((l) => l.code === code)) return;
      current = code;
      renderLabel();
    },
  };
}
