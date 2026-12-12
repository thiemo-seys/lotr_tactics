import { ARENAS, ARENA_IDS, arenaOf, type ArenaId } from '../look.js';
import type { FightScene } from '../scene.js';
import { ambienceButton } from './ambience-choice.js';
import { el, icon } from './dom.js';

const KEY = 'lotr-tactics-arena';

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
  } catch {}
}

export function arenaMenu(list: HTMLElement, scene: FightScene): void {
  let chosen = savedArena();
  const items = ARENA_IDS.map((id) => {
    const item = el('button', 'hud-menu-item radio-option', ARENAS[id].name, el('span', 'check radio'));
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
