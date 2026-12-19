import { BOARD_COLS, PLAYER, TEAM_ROWS } from '@lotr-tactics/sim';
import type { PageLayout } from '../lesson-dock.js';
import type { FightScene } from '../scene.js';
import type { Box } from '../tip-place.js';

const HEAD_ROOM = 1.2;
const FOOT_ROOM = 0.5;

export function readLayout(scene: FightScene, targets: readonly Box[]): PageLayout {
  const view = { width: window.innerWidth, height: window.innerHeight };
  const shopBar = rectOf('#shop-bar')?.top ?? view.height;
  const giftOptions = rectOf('#gift-options');
  const council = rectOf('#council') === null ? null : councilLayout();
  const reopen = rectOf('#show-gifts') ?? rectOf('#show-council');
  return {
    view,
    topBar: Math.max(rectOf('#hud')?.bottom ?? 0, rectOf('#round .round-banner')?.bottom ?? 0),
    traits: rectOf('#traits'),
    players: rectOf('#players'),
    shopBar,
    tiles: rectsOf('#player-bar > .hud-tile'),
    board: council === null && giftOptions === null ? { ...boardBoxes(scene), reopen } : null,
    gift: giftOptions === null ? null : { options: giftOptions, parts: rectsOf('#gift-tier, #gift-title, #gift-options, #gift-offer .gift-actions, #gift-offer .gift-rule') },
    council,
    targets,
  };
}

function councilLayout(): PageLayout['council'] {
  return { cards: rectsOf('#options .council-card'), order: rectsOf('#council-order .council-pair'), head: rectsOf('#council .panel-head > *') };
}

function boardBoxes(scene: FightScene): { rows: Box[]; bench: Box } {
  const rows: Box[] = [];
  for (let row = 0; row < TEAM_ROWS; row++) {
    const first = scene.placeOnScreen({ col: 0, row });
    const hex = scene.placeOnScreen({ col: 1, row }).x - first.x;
    rows.push(around(first, scene.placeOnScreen({ col: BOARD_COLS - 1, row }), hex));
  }
  const first = scene.placeOnScreen({ bench: 0 });
  const slot = scene.placeOnScreen({ bench: 1 }).x - first.x;
  return { rows, bench: around(first, scene.placeOnScreen({ bench: PLAYER.benchSize - 1 }), slot) };
}

function around(first: { x: number; y: number }, last: { x: number; y: number }, hex: number): Box {
  return { left: first.x - hex / 2, right: last.x + hex / 2, top: Math.min(first.y, last.y) - hex * HEAD_ROOM, bottom: Math.max(first.y, last.y) + hex * FOOT_ROOM };
}

function rectOf(selector: string): Box | null {
  const element = document.querySelector(selector);
  return element === null ? null : visibleRect(element);
}

function rectsOf(selector: string): Box[] {
  const boxes: Box[] = [];
  for (const element of document.querySelectorAll(selector)) {
    const rect = visibleRect(element);
    if (rect !== null) boxes.push(rect);
  }
  return boxes;
}

export function visibleRect(element: Element): Box | null {
  if (element.getClientRects().length === 0) return null;
  const { left, top, right, bottom } = element.getBoundingClientRect();
  return right - left > 0 && bottom - top > 0 ? { left, top, right, bottom } : null;
}
