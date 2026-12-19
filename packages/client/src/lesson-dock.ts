import type { Box } from './tip-place.js';

export type CardShape = 'banner' | 'column';

export interface Size {
  readonly width: number;
  readonly height: number;
}

export interface Dock {
  readonly shape: CardShape;
  readonly area: Box;
  readonly align: 'start' | 'center' | 'end';
  readonly from: 'top' | 'bottom';
}

export interface Docked {
  dock: number;
  shape: CardShape;
  width: number;
  left: number;
  top: number;
  harm: number;
  softHarm: number;
}

export interface PageLayout {
  readonly view: Size;
  readonly topBar: number;
  readonly traits: Box | null;
  readonly players: Box | null;
  readonly shopBar: number;
  readonly tiles: readonly Box[];
  readonly board: { readonly rows: readonly Box[]; readonly bench: Box; readonly reopen: Box | null } | null;
  readonly gift: { readonly options: Box; readonly parts: readonly Box[] } | null;
  readonly council: { readonly cards: readonly Box[]; readonly order: readonly Box[]; readonly head: readonly Box[] } | null;
  readonly targets: readonly Box[];
}

export const CARD_WIDTH: Readonly<Record<CardShape, { readonly min: number; readonly max: number }>> = {
  banner: { min: 560, max: 720 },
  column: { min: 190, max: 260 },
};

export const EDGE = 12;
export const DOCK_GAP = 10;
export const FRAME_INSET = { top: 11, side: 2 } as const;

export interface Protected {
  readonly hard: readonly Box[];
  readonly soft: readonly Box[];
}

export function docksOf(page: PageLayout): Dock[] {
  if (page.council !== null) return councilDocks(page.council);
  const { view, traits, players, topBar } = page;
  const right = view.width - EDGE;
  const column = CARD_WIDTH.column.max;
  if (page.gift !== null) {
    const { options } = page.gift;
    const floor = Math.min(page.shopBar, ...page.tiles.map((t) => t.top)) - DOCK_GAP;
    return [
      { shape: 'column', align: 'end', from: 'top', area: box(EDGE, (traits?.bottom ?? topBar) + DOCK_GAP, options.left - DOCK_GAP, floor) },
      { shape: 'column', align: 'start', from: 'top', area: box(options.right + DOCK_GAP, topBar + DOCK_GAP, right, floor) },
    ];
  }
  const floor = page.shopBar - DOCK_GAP;
  const between = box(traits === null ? EDGE : traits.right + DOCK_GAP, Math.max(topBar, page.board?.reopen?.bottom ?? 0) + DOCK_GAP, players === null ? right : players.left - DOCK_GAP, floor);
  const docks: Dock[] = [
    { shape: 'banner', align: 'center', from: 'top', area: between },
    { shape: 'column', align: 'start', from: 'bottom', area: box(EDGE, topBar + DOCK_GAP, EDGE + column, floor) },
  ];
  if (page.board !== null) docks.push({ shape: 'column', align: 'end', from: 'top', area: box(Math.max(...page.board.rows.map((b) => b.right)) + DOCK_GAP, between.top, between.right, floor) });
  if (players !== null) docks.push({ shape: 'column', align: 'end', from: 'top', area: box(right - column, players.bottom + DOCK_GAP, right, floor) });
  docks.push({ shape: 'column', align: 'end', from: 'top', area: box(right - column, topBar + DOCK_GAP, right, floor) });
  return docks;
}

export function protectedOf(page: PageLayout): Protected {
  const hard: Box[] = [...page.targets];
  const soft: Box[] = [];
  if (page.council !== null) return { hard: hard.concat(page.council.cards, page.council.order, page.council.head), soft };
  hard.push(box(0, 0, page.view.width, page.topBar), box(0, page.shopBar, page.view.width, page.view.height), ...page.tiles);
  if (page.traits !== null) hard.push(page.traits);
  if (page.gift !== null) return { hard: hard.concat(page.gift.parts), soft };
  if (page.players !== null) soft.push(page.players);
  if (page.board !== null) {
    hard.push(...page.board.rows, page.board.bench);
    if (page.board.reopen !== null) hard.push(page.board.reopen);
  }
  return { hard, soft };
}

export function dockCard(docks: readonly Dock[], heightOf: (shape: CardShape, width: number) => number, protect: Protected, view: Size, target: Box | null): Docked {
  const best: Docked = { dock: -1, shape: 'column', width: CARD_WIDTH.column.max, left: EDGE, top: EDGE, harm: Infinity, softHarm: Infinity };
  let bestDistance = Infinity;
  docks.forEach((dock, i) => {
    const { area } = dock;
    const width = Math.max(CARD_WIDTH[dock.shape].min, Math.min(CARD_WIDTH[dock.shape].max, Math.floor(area.right - area.left)));
    const height = heightOf(dock.shape, width);
    const x = dock.align === 'start' ? area.left : dock.align === 'end' ? area.right - width : (area.left + area.right - width) / 2;
    const left = Math.round(clamp(x, EDGE, view.width - width - EDGE));
    const top = Math.round(clamp(dock.from === 'top' ? area.top : area.bottom - height, EDGE, view.height - height - EDGE));
    let harm = 0;
    let softHarm = 0;
    for (const p of protect.hard) harm += overlapArea(left, top, left + width, top + height, p);
    for (const p of protect.soft) softHarm += overlapArea(left, top, left + width, top + height, p);
    const distance = target === null || harm + softHarm > 0 ? 0 : (left + width / 2 - (target.left + target.right) / 2) ** 2 + (top + height / 2 - (target.top + target.bottom) / 2) ** 2;
    const worse = harm !== best.harm ? harm > best.harm : softHarm !== best.softHarm ? softHarm > best.softHarm : distance >= bestDistance;
    if (worse) return;
    bestDistance = distance;
    Object.assign(best, { dock: i, shape: dock.shape, width, left, top, harm, softHarm });
  });
  return best;
}

export function clampFrame(target: Box, pad: number, view: Size, out: Box): Box {
  out.left = Math.max(FRAME_INSET.side, target.left - pad);
  out.top = Math.max(FRAME_INSET.top, target.top - pad);
  out.right = Math.min(view.width - FRAME_INSET.side, target.right + pad);
  out.bottom = Math.min(view.height - FRAME_INSET.side, target.bottom + pad);
  return out;
}

export function overlapArea(left: number, top: number, right: number, bottom: number, b: Box): number {
  const w = Math.min(right, b.right) - Math.max(left, b.left);
  const h = Math.min(bottom, b.bottom) - Math.max(top, b.top);
  return w > 0 && h > 0 ? w * h : 0;
}

function councilDocks(council: NonNullable<PageLayout['council']>): Dock[] {
  const docks: Dock[] = [];
  const cards = council.cards;
  const last = cards.at(-1);
  const before = cards.at(-2);
  if (last !== undefined && before !== undefined && before.top === last.top) {
    const cell = last.left + (last.left - before.left);
    const rowEnd = Math.max(...cards.map((c) => c.right));
    if (rowEnd - cell >= (last.right - last.left) / 2) docks.push({ shape: 'column', align: 'start', from: 'top', area: box(cell, last.top, rowEnd, last.bottom) });
  }
  const order = council.order;
  if (order.length > 0 && cards.length > 0) {
    const top = Math.min(...order.map((o) => o.top));
    const bottom = Math.max(...order.map((o) => o.bottom));
    const fromLeft = Math.min(...cards.map((c) => c.left));
    const toRight = Math.max(...cards.map((c) => c.right));
    docks.push({ shape: 'column', align: 'end', from: 'top', area: box(fromLeft, top, Math.min(...order.map((o) => o.left)) - DOCK_GAP, bottom) });
    docks.push({ shape: 'column', align: 'start', from: 'top', area: box(Math.max(...order.map((o) => o.right)) + DOCK_GAP, top, toRight, bottom) });
  }
  return docks;
}

function box(left: number, top: number, right: number, bottom: number): Box {
  return { left, top, right, bottom };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
