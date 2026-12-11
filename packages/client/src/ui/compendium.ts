// The Compendium (docs/game-spec.md section 12, The Compendium): a drawer on the play page's right that
// opens from the top bar or with H and doesn't pause the game, with tabs for units, traits, items,
// statuses and rules, and a search over them. What it says comes from compendium.ts; here it is drawn
// in one set of markup that both looks, the codex and Lórien, style (styles/compendium*.css). It only
// shows the game's data, never changes a fight.

import { TRAITS, UNITS, type ItemId, type Star, type TraitId, type UnitId } from '@lotr-tactics/sim';
import type { AbilityPart } from '../abilities.js';
import { TRAIT_ICONS } from '../icons.js';
import {
  BOOK_KEYS,
  BOOK_TABS,
  TAB_NAMES,
  bookItems,
  bookRules,
  bookStatuses,
  bookTraits,
  bookUnits,
  recipeGrid,
  search,
  type BookHit,
  type BookIndex,
  type BookLook,
  type BookTab,
} from '../compendium.js';
import { actionTip, textTip } from '../tips.js';
import { TRAIT_COLOURS } from '../traits.js';
import { itemChip } from './chips.js';
import { el, icon, kbd } from './dom.js';
import { bookLookMenu } from './compendium-choice.js';
import { portraitOrEmblem } from './tip-card.js';
import { setTip } from './tooltip.js';
import '../styles/compendium.css';

type Cost = 1 | 2 | 3 | 4 | 5;

interface State {
  tab: BookTab;
  unit: UnitId;
  star: Star;
  cost: Cost | null;
  trait: TraitId;
  item: ItemId;
  query: string;
}

/** The Compendium as play.ts drives it. */
export interface Compendium {
  /** Whether a game is on screen: only then can the book open; it closes and its button hides when one isn't. */
  sync(inGame: boolean): void;
}

/**
 * Builds the Compendium into `drawer`, opened and closed by `button` and by H, closed by Escape, with
 * its look chosen in the play page's menu, `menu`.
 */
export function compendium(drawer: HTMLElement, button: HTMLButtonElement, menu: HTMLElement): Compendium {
  const book: BookIndex = { units: bookUnits(), traits: bookTraits(), items: bookItems(), statuses: bookStatuses() };
  const state: State = { tab: 'units', unit: book.units[0]!.id, star: 1, cost: null, trait: book.traits[0]!.id, item: 'blade', query: '' };

  const title = el('h2', 'cm-title', 'The Compendium');
  title.id = 'compendium-title';
  const searchBox = el('input', 'cm-search');
  searchBox.type = 'search';
  searchBox.placeholder = 'Search';
  searchBox.setAttribute('aria-label', 'Search the Compendium');
  searchBox.spellcheck = false;
  const close = el('button', 'cm-close', icon('cross'));
  close.type = 'button';
  close.setAttribute('aria-label', 'Close the Compendium');
  const tabs = BOOK_TABS.map((tab) => {
    const t = el('button', 'cm-tab', TAB_NAMES[tab]);
    t.type = 'button';
    t.setAttribute('role', 'tab');
    t.addEventListener('click', () => go({ tab, query: '' }));
    return { tab, t };
  });
  const tabList = el('nav', 'cm-tabs', ...tabs.map((t) => t.t));
  tabList.setAttribute('role', 'tablist');
  tabList.setAttribute('aria-label', 'Sections');
  const body = el('div', 'cm-body');
  body.setAttribute('role', 'tabpanel');
  body.tabIndex = -1;
  drawer.replaceChildren(el('header', 'cm-head', el('span', 'cm-mark', icon('book')), title, el('label', 'cm-find', icon('search'), searchBox), close), tabList, body);
  drawer.setAttribute('aria-labelledby', title.id);
  drawer.tabIndex = -1;

  const go = (change: Partial<State>) => {
    // A star level or a cost filter redraws the same page, which keeps its place; anything else opens another.
    const samePage = Object.keys(change).every((key) => key === 'star' || key === 'cost');
    Object.assign(state, change);
    if (change.query !== undefined && searchBox.value !== change.query) searchBox.value = change.query;
    draw(samePage);
  };

  const draw = (samePage = false) => {
    for (const { tab, t } of tabs) t.setAttribute('aria-selected', String(state.query === '' && tab === state.tab));
    const scroll = samePage ? body.scrollTop : 0;
    // The button the person pressed is rebuilt; its new self takes the focus back, or else the page does.
    const focused = body.contains(document.activeElement) ? ((document.activeElement as HTMLElement).dataset.key ?? '') : null;
    body.dataset.tab = state.query === '' ? state.tab : 'search';
    if (state.query !== '') body.replaceChildren(...results(search(book, state.query), (hit) => go(openHit(hit))));
    else if (state.tab === 'units') body.replaceChildren(...unitsView(book, state, go));
    else if (state.tab === 'traits') body.replaceChildren(...traitsView(book, state, go));
    else if (state.tab === 'items') body.replaceChildren(...itemsView(book, state, go));
    else if (state.tab === 'statuses') body.replaceChildren(...statusesView(book, go));
    else body.replaceChildren(...rulesView());
    body.scrollTop = scroll;
    if (focused !== null) (body.querySelector<HTMLElement>(`[data-key="${focused}"]`) ?? body).focus({ preventScroll: true });
  };

  let open = false;
  let available = false;
  const setOpen = (on: boolean) => {
    if (on && !available) return;
    open = on;
    drawer.hidden = !on;
    button.setAttribute('aria-expanded', String(on));
    if (on) {
      draw();
      drawer.focus({ preventScroll: true });
    } else if (drawer.contains(document.activeElement)) button.focus({ preventScroll: true });
  };
  button.addEventListener('click', () => setOpen(!open));
  close.addEventListener('click', () => setOpen(false));
  searchBox.addEventListener('input', () => go({ query: searchBox.value }));
  setTip(button, actionTip('The Compendium', 'Every unit, trait, item and status, and the rules.', null, 'H'));

  // After an open menu's own Escape, which stops at the document (ui/dropdown.ts), and ahead of the
  // page's, registered after this: Escape closes the book rather than leaving another player's board.
  window.addEventListener('keydown', (event) => {
    const typing = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement;
    if (event.key === 'Escape' && open) {
      event.stopImmediatePropagation();
      if (event.target === searchBox && searchBox.value !== '') go({ query: '' });
      else setOpen(false);
    } else if ((event.key === 'h' || event.key === 'H') && !event.repeat && !typing && !event.ctrlKey && !event.metaKey && !event.altKey) {
      setOpen(!open);
    }
  });

  bookLookMenu(menu, (look: BookLook) => {
    for (const other of ['codex', 'lorien'] as const) drawer.classList.toggle(`look-${other}`, other === look);
  });

  return {
    sync(inGame: boolean) {
      if (inGame === available) return;
      available = inGame;
      button.hidden = !inGame;
      if (!inGame && open) setOpen(false);
    },
  };
}

type Go = (change: Partial<State>) => void;

function openHit(hit: BookHit): Partial<State> {
  const at: Partial<State> = { tab: hit.tab, query: '' };
  if (hit.tab === 'units') return { ...at, unit: hit.id as UnitId, cost: null };
  if (hit.tab === 'traits') return { ...at, trait: hit.id as TraitId };
  if (hit.tab === 'items') return { ...at, item: hit.id as ItemId };
  return at;
}

function results(hits: readonly BookHit[], pick: (hit: BookHit) => void): Node[] {
  if (hits.length === 0) return [el('p', 'cm-empty', 'Nothing found.')];
  return [
    el(
      'ul',
      'cm-results',
      ...hits.map((hit) => {
        const b = button('cm-hit', el('span', 'cm-hit-name', hit.name), el('span', 'cm-hit-kind', hit.kind));
        b.addEventListener('click', () => pick(hit));
        return el('li', '', b);
      }),
    ),
  ];
}

function button(className: string, ...children: (Node | string | null)[]): HTMLButtonElement {
  const b = el('button', className, ...children);
  b.type = 'button';
  return b;
}

function pressed(b: HTMLElement, on: boolean): HTMLElement {
  b.setAttribute('aria-pressed', String(on));
  return b;
}

function traitChip(trait: TraitId, go: Go): HTMLElement {
  const b = button('cm-trait', icon(TRAIT_ICONS[trait]), el('span', '', TRAITS[trait].name));
  b.style.setProperty('--trait', TRAIT_COLOURS[trait]);
  b.dataset.key = `trait:${trait}`;
  b.addEventListener('click', () => go({ tab: 'traits', trait }));
  return b;
}

function unitLink(id: UnitId, go: Go, withName = true): HTMLElement {
  const b = button(`cm-unit-link cost-${UNITS[id].cost}`, el('span', 'cm-face', portraitOrEmblem(id)), withName ? el('span', 'cm-link-name', UNITS[id].name) : null);
  if (!withName) {
    b.setAttribute('aria-label', UNITS[id].name);
    setTip(b, textTip(UNITS[id].name));
  }
  b.dataset.key = `link:${id}`;
  b.addEventListener('click', () => go({ tab: 'units', unit: id, cost: null }));
  return b;
}

function unitsView(book: BookIndex, state: State, go: Go): Node[] {
  const u = book.units.find((x) => x.id === state.unit) ?? book.units[0]!;
  const stars = ([1, 2, 3] as const).map((star) => {
    const b = pressed(button('cm-star', '★'.repeat(star)), star === state.star);
    b.setAttribute('aria-label', `${star} star`);
    b.dataset.key = `star:${star}`;
    b.addEventListener('click', () => go({ star }));
    return b;
  });
  const detail = el(
    'article',
    `cm-detail cm-unit cost-${u.cost}`,
    el('div', 'cm-portrait', portraitOrEmblem(u.id)),
    el(
      'div',
      'cm-info',
      el('p', 'cm-eyebrow', el('span', 'cm-cost', String(u.cost)), ` gold · ${u.role}`),
      el('h3', 'cm-name', u.name),
      el('div', 'cm-traits', ...u.traits.map((t) => traitChip(t, go))),
      el('div', 'cm-stars', ...stars),
      el('hr', 'cm-rule'),
      el('h4', 'cm-ability', u.ability.name, u.ability.mana === null ? null : el('span', 'cm-mana', `${u.ability.mana} mana`)),
      ...u.ability.lines.map((line) => el('p', 'cm-text', ...line.map((part) => abilityPart(part, state.star)))),
      el('dl', 'cm-stats', ...u.stats[state.star - 1]!.flatMap((s) => [el('div', '', el('dt', '', s.label), el('dd', '', s.value))])),
    ),
  );
  const filters = ([null, 1, 2, 3, 4, 5] as const).map((cost) => {
    const b = pressed(button(`cm-filter${cost === null ? '' : ` cost-${cost}`}`, cost === null ? 'All' : String(cost)), cost === state.cost);
    if (cost !== null) b.setAttribute('aria-label', `${cost} gold`);
    b.dataset.key = `cost:${cost ?? 'all'}`;
    b.addEventListener('click', () => go({ cost }));
    return b;
  });
  const list = book.units
    .filter((x) => state.cost === null || x.cost === state.cost)
    .map((x) => {
      const b = pressed(
        button(`cm-card cost-${x.cost}`, el('span', 'cm-face', portraitOrEmblem(x.id)), el('span', 'cm-card-cost', String(x.cost)), el('span', 'cm-card-name', x.name), el('span', 'cm-card-sub', x.traits.map((t) => TRAITS[t].name).join(' · '))),
        x.id === u.id,
      );
      // The codex shows only the face, so its name comes on hover.
      setTip(b, () => (b.closest('.look-codex') === null ? null : textTip(x.name)));
      b.dataset.key = `unit:${x.id}`;
      b.addEventListener('click', () => go({ unit: x.id }));
      return b;
    });
  return [detail, el('section', 'cm-index', el('div', 'cm-index-head', el('h4', '', 'Every unit'), el('div', 'cm-filters', ...filters)), el('div', 'cm-cards', ...list))];
}

/** A number bold, with its value at each star level when it changes with them, the chosen one lit. */
function abilityPart(part: AbilityPart, star: Star): Node | string {
  if ('text' in part) return part.text;
  const className = part.damage === undefined ? 'cm-value' : `cm-value ${part.damage}`;
  if (part.stars === undefined) return el('b', className, part.value);
  return el('span', 'cm-by-star', ...part.stars.flatMap((value, i) => [i === 0 ? null : el('span', 'cm-slash', '/'), i + 1 === star ? el('b', className, value) : el('span', '', value)]));
}

function traitsView(book: BookIndex, state: State, go: Go): Node[] {
  const t = book.traits.find((x) => x.id === state.trait) ?? book.traits[0]!;
  const list = book.traits.map((x) => {
    const b = pressed(button('cm-card cm-trait-card', icon(TRAIT_ICONS[x.id]), el('span', 'cm-card-name', x.name), el('span', 'cm-card-sub', x.kind)), x.id === t.id);
    b.style.setProperty('--trait', TRAIT_COLOURS[x.id]);
    b.dataset.key = `pick:${x.id}`;
    b.addEventListener('click', () => go({ trait: x.id }));
    return b;
  });
  const detail = el(
    'article',
    'cm-detail cm-trait-detail',
    el('div', 'cm-emblem', icon(TRAIT_ICONS[t.id])),
    el(
      'div',
      'cm-info',
      el('p', 'cm-eyebrow', t.kind),
      el('h3', 'cm-name', t.name),
      t.rule === null ? null : el('p', 'cm-text', t.rule),
      t.effect === null ? null : el('p', 'cm-text', t.effect),
      el('ol', 'cm-levels', ...t.levels.map((l) => el('li', '', el('span', 'cm-count', String(l.count)), el('span', '', l.text)))),
      el('div', 'cm-links', ...t.units.map((u) => unitLink(u.id, go))),
    ),
  );
  detail.style.setProperty('--trait', TRAIT_COLOURS[t.id]);
  return [detail, el('section', 'cm-index', el('div', 'cm-cards cm-trait-cards', ...list))];
}

function itemsView(book: BookIndex, state: State, go: Go): Node[] {
  const i = book.items.find((x) => x.id === state.item) ?? book.items[0]!;
  const pick = (id: ItemId, size: 'md' | 'lg' = 'md') => {
    const b = pressed(button('cm-item', itemChip(id, size, false)), id === i.id);
    b.setAttribute('aria-label', book.items.find((x) => x.id === id)!.name);
    b.dataset.key = `item:${id}`;
    b.addEventListener('click', () => go({ item: id }));
    return b;
  };
  const { components, cells } = recipeGrid();
  const grid = el(
    'div',
    'cm-grid',
    el('span', 'cm-corner'),
    ...components.map((c) => pick(c)),
    ...components.flatMap((c, row) => [pick(c), ...cells[row]!.map((id) => (id === null ? el('span', 'cm-none') : pick(id)))]),
  );
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-label', 'Recipes: each item where its two components meet');
  const rings = book.items.filter((x) => x.kind === 'ring-of-power').map((x) => pick(x.id));
  const detail = el(
    'article',
    'cm-detail cm-item-detail',
    el('div', 'cm-glow', itemChip(i.id, 'xl', false)),
    el(
      'div',
      'cm-info',
      el('p', 'cm-eyebrow', i.kindText),
      el('h3', 'cm-name', i.name),
      i.stats.length === 0 ? null : el('ul', 'cm-item-stats', ...i.stats.map((s) => el('li', '', s))),
      i.effect === null ? null : el('p', 'cm-text', i.effect),
      i.kin === null ? null : el('p', 'cm-text', i.kin),
    ),
  );
  return [detail, el('section', 'cm-index', el('h4', '', 'Recipes'), grid, el('h4', '', 'Rings of Power'), el('div', 'cm-rings', ...rings))];
}

function statusesView(book: BookIndex, go: Go): Node[] {
  return [
    el(
      'div',
      'cm-statuses',
      ...book.statuses.map((s) =>
        el(
          'article',
          'cm-status',
          el('span', 'cm-status-icon', icon(s.icon)),
          el('div', 'cm-info', el('h3', 'cm-status-name', s.name), el('p', 'cm-text', s.text), s.from.length === 0 ? null : el('div', 'cm-links', ...s.from.map((u) => unitLink(u, go, false)))),
        ),
      ),
    ),
  ];
}

function rulesView(): Node[] {
  return [
    el(
      'div',
      'cm-rules',
      ...bookRules().map((r) =>
        el(
          'section',
          'cm-rule-section',
          el('h3', 'cm-rule-title', icon(r.icon), r.title),
          ...r.lines.map((line) => el('p', 'cm-text', line)),
          r.table === undefined
            ? null
            : el(
                'table',
                'cm-table',
                el('thead', '', el('tr', '', ...r.table.head.map((h) => el('th', '', h)))),
                el('tbody', '', ...r.table.rows.map((row) => el('tr', '', ...row.map((cell, i) => el(i === 0 ? 'th' : 'td', '', cell))))),
              ),
        ),
      ),
      el(
        'section',
        'cm-rule-section',
        el('h3', 'cm-rule-title', icon('menu'), 'Keys'),
        el('dl', 'cm-keys', ...BOOK_KEYS.flatMap((k) => [el('div', '', el('dt', '', ...k.key.split(' ').map((part) => kbd(part))), el('dd', '', k.what))])),
      ),
    ),
  ];
}
