// The choice of arena the board stands in (docs/viewer-spec.md section 3, Arena; docs/game-spec.md
// section 12, Arena): in the play page's menu and the viewer's top bar, the same choice for both,
// remembered in the browser. It only changes what is drawn round the board, never a fight.

import { ARENAS, ARENA_IDS, arenaOf, type ArenaId } from '../look.js';
import type { FightScene } from '../scene.js';
import { ambienceButton } from './ambience-choice.js';
import { el, icon } from './dom.js';

const KEY = 'lotr-tactics-arena';

/** The arena the person last chose, or the default until they choose. */
export function savedArena(): ArenaId {
  try {
    return arenaOf(localStorage.getItem(KEY));
  } catch {
    return arenaOf(null);
  }
}

function save(id: ArenaId): void {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // The choice just isn't remembered.
  }
}

/**
 * The arenas as a group of choices at the end of the play page's menu, `list`, each a toggle that
 * leaves the menu open, so the person sees the arena change behind it, and after them the switch
 * that lets the arenas move or holds them still (ambience-choice.ts).
 */
export function arenaMenu(list: HTMLElement, scene: FightScene): void {
  let chosen = savedArena();
  const items = ARENA_IDS.map((id) => {
    const item = el('button', 'hud-menu-item arena-option', ARENAS[id].name, el('span', 'check radio'));
    item.type = 'button';
    item.addEventListener('click', (event) => {
      choose(id);
      if (event.detail > 0) item.blur();
    });
    return { id, item };
  });
  const group = el('div', 'hud-menu-group', ...items.map((i) => i.item));
  group.setAttribute('role', 'group');
  group.setAttribute('aria-labelledby', 'arena-heading');
  const heading = el('span', 'hud-menu-heading', icon('arena'), 'Arena');
  heading.id = 'arena-heading';
  const moving = el('button', 'hud-menu-item', icon('volcano'), 'Ambience', el('span', 'check'));
  moving.type = 'button';
  list.append(heading, group, moving);
  ambienceButton(moving, scene);

  const show = () => {
    for (const { id, item } of items) item.setAttribute('aria-pressed', String(id === chosen));
  };
  const choose = (id: ArenaId) => {
    chosen = id;
    scene.setArena(id);
    save(id);
    show();
  };
  show();
}

/** The arenas in the viewer's `select`. */
export function arenaSelect(select: HTMLSelectElement, scene: FightScene): void {
  select.replaceChildren(...ARENA_IDS.map((id) => new Option(ARENAS[id].name, id)));
  select.value = savedArena();
  select.addEventListener('change', () => {
    const id = arenaOf(select.value);
    scene.setArena(id);
    save(id);
    select.blur();
  });
}
