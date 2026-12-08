// The choice of how a hovered trait shows its units (docs/game-spec.md section 12, The trait
// highlight): a group of choices in the play page's menu, remembered in the browser. It only changes
// what is drawn, never a fight.

import { HIGHLIGHTS, highlightOf, type HighlightStyle } from '../look.js';
import { el, icon } from './dom.js';

const KEY = 'lotr-tactics-trait-highlight';

const NAMES: Readonly<Record<HighlightStyle, string>> = { spotlight: 'Spotlight', sigils: 'Sigils', off: 'Off' };

/** The look the person last chose, or the spotlight until they choose. */
export function savedHighlight(): HighlightStyle {
  try {
    return highlightOf(localStorage.getItem(KEY));
  } catch {
    return highlightOf(null);
  }
}

function save(style: HighlightStyle): void {
  try {
    localStorage.setItem(KEY, style);
  } catch {
    // The choice just isn't remembered.
  }
}

/**
 * The looks as a group of choices at the end of the play page's menu, `list`, each a toggle that
 * leaves the menu open; `choose` is called with the saved one at once and each one chosen after.
 */
export function highlightMenu(list: HTMLElement, choose: (style: HighlightStyle) => void): void {
  let chosen = savedHighlight();
  const items = HIGHLIGHTS.map((style) => {
    const item = el('button', 'hud-menu-item radio-option', NAMES[style], el('span', 'check radio'));
    item.type = 'button';
    item.addEventListener('click', (event) => {
      chosen = style;
      save(style);
      show();
      choose(style);
      if (event.detail > 0) item.blur();
    });
    return { style, item };
  });
  const group = el('div', 'hud-menu-group', ...items.map((i) => i.item));
  group.setAttribute('role', 'group');
  group.setAttribute('aria-labelledby', 'highlight-heading');
  const heading = el('span', 'hud-menu-heading', icon('board'), 'Trait highlight');
  heading.id = 'highlight-heading';
  list.append(heading, group);
  const show = () => {
    for (const { style, item } of items) item.setAttribute('aria-pressed', String(style === chosen));
  };
  show();
  choose(chosen);
}
