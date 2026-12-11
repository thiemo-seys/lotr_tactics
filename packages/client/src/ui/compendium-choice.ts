// The choice of the Compendium's look (docs/game-spec.md section 12, The Compendium): a group of choices
// in the play page's menu, remembered in the browser. It only changes how the book is drawn.

import { BOOK_LOOKS, bookLookOf, type BookLook } from '../compendium.js';
import { el, icon } from './dom.js';

const KEY = 'lotr-tactics-compendium-look';

const NAMES: Readonly<Record<BookLook, string>> = { codex: 'Codex', lorien: 'Lórien' };

/** The look the person last chose, or the codex until they choose. */
export function savedBookLook(): BookLook {
  try {
    return bookLookOf(localStorage.getItem(KEY));
  } catch {
    return bookLookOf(null);
  }
}

function save(look: BookLook): void {
  try {
    localStorage.setItem(KEY, look);
  } catch {
    // The choice just isn't remembered.
  }
}

/**
 * The looks as a group of choices at the end of the play page's menu, `list`, each a toggle that
 * leaves the menu open; `choose` is called with the saved one at once and each one chosen after.
 */
export function bookLookMenu(list: HTMLElement, choose: (look: BookLook) => void): void {
  let chosen = savedBookLook();
  const items = BOOK_LOOKS.map((look) => {
    const item = el('button', 'hud-menu-item radio-option', NAMES[look], el('span', 'check radio'));
    item.type = 'button';
    item.addEventListener('click', (event) => {
      chosen = look;
      save(look);
      show();
      choose(look);
      if (event.detail > 0) item.blur();
    });
    return { look, item };
  });
  const group = el('div', 'hud-menu-group', ...items.map((i) => i.item));
  group.setAttribute('role', 'group');
  group.setAttribute('aria-labelledby', 'compendium-look-heading');
  const heading = el('span', 'hud-menu-heading', icon('book'), 'Compendium');
  heading.id = 'compendium-look-heading';
  list.append(heading, group);
  const show = () => {
    for (const { look, item } of items) item.setAttribute('aria-pressed', String(look === chosen));
  };
  show();
  choose(chosen);
}
