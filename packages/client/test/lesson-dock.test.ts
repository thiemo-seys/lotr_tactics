import { describe, expect, it } from 'vitest';
import { CARD_WIDTH, EDGE, FRAME_INSET, clampFrame, dockCard, docksOf, overlapArea, protectedOf, type CardShape, type PageLayout } from '../src/lesson-dock.js';
import type { Box } from '../src/tip-place.js';

type Quad = readonly [number, number, number, number];

const box = ([left, top, right, bottom]: Quad): Box => ({ left, top, right, bottom });

const HEAD_ROOM = 1.2;
const FOOT_ROOM = 0.5;
const around = (fromX: number, toX: number, y: number, hex: number): Box => ({ left: fromX - hex / 2, right: toX + hex / 2, top: y - hex * HEAD_ROOM, bottom: y + hex * FOOT_ROOM });

interface Measured {
  readonly view: { width: number; height: number };
  readonly topBar: number;
  readonly rows: readonly (readonly [number, number, number, number])[];
  readonly bench: readonly [number, number, number];
  readonly players: Quad;
  readonly shopBar: number;
  readonly tiles: readonly Quad[];
  readonly gift: { readonly options: Quad; readonly parts: readonly Quad[] };
  readonly council: { readonly cards: readonly Quad[]; readonly order: readonly Quad[]; readonly head: readonly Quad[] } | null;
}

const councilAt = (left: number, cardTop: number, cardHeight: number): NonNullable<Measured['council']> => ({
  cards: Array.from({ length: 9 }, (_, i) => {
    const x = left + (i % 5) * 243.2;
    const y = cardTop + Math.floor(i / 5) * (cardHeight + 16);
    return [x, y, x + 227.2, y + cardHeight] as const;
  }),
  order: [0, 1, 2, 3].map((pair) => [left + 246 + pair * 184, 84, left + 246 + pair * 184 + 156, 195] as const),
  head: [[left, 32, left + 300, 64], [left + 706, 26, left + 1020, 70], [left + 1034, 26, left + 1200, 70]],
});

const MEASURED: Readonly<Record<string, Measured>> = {
  '1280x720': {
    view: { width: 1280, height: 720 },
    topBar: 97.5,
    rows: [[395, 847, 360, 75], [444, 871, 306, 71], [421, 825, 258, 67], [464, 848, 215, 64]],
    bench: [335, 945, 452],
    players: [1116, 72, 1268, 440],
    shopBar: 554,
    tiles: [[378, 500, 643, 544], [653, 500, 729, 544], [739, 500, 902, 544]],
    gift: { options: [314, 203, 966, 424], parts: [[583, 131, 697, 149], [385, 153, 895, 180], [314, 203, 966, 424], [462, 440, 818, 468]] },
    council: councilAt(40, 213, 233),
  },
  '1366x768': {
    view: { width: 1366, height: 768 },
    topBar: 99.5,
    rows: [[422, 904, 384, 80], [474, 929, 326, 76], [450, 881, 275, 71], [495, 905, 229, 69]],
    bench: [358, 1008, 481],
    players: [1202, 72, 1354, 486],
    shopBar: 590,
    tiles: [[421, 536, 686, 580], [696, 536, 772, 580], [782, 536, 945, 580]],
    gift: { options: [336, 215, 1030, 452], parts: [[626, 141, 740, 159], [413, 163, 953, 191], [336, 215, 1030, 452], [497, 470, 869, 500]] },
    council: councilAt(83, 213, 257),
  },
  '1440x900': {
    view: { width: 1440, height: 900 },
    topBar: 99.5,
    rows: [[401, 990, 469, 98], [465, 1022, 399, 93], [434, 962, 337, 88], [490, 991, 280, 84]],
    bench: [323, 1117, 589],
    players: [1276, 72, 1426, 486],
    shopBar: 722,
    tiles: [[458, 668, 723, 712], [733, 668, 809, 712], [819, 668, 982, 712]],
    gift: { options: [322, 228, 1118, 552], parts: [[662, 128, 778, 146], [355, 150, 1085, 195], [322, 228, 1118, 552], [525, 580, 915, 620], [565, 632, 875, 646]] },
    council: councilAt(120, 213, 323),
  },
  '1920x1080': {
    view: { width: 1920, height: 1080 },
    topBar: 99.5,
    rows: [[561, 1298, 586, 123], [641, 1337, 499, 116], [603, 1262, 420, 110], [673, 1299, 350, 104]],
    bench: [463, 1457, 735],
    players: [1756, 72, 1906, 486],
    shopBar: 902,
    tiles: [[698, 848, 963, 892], [973, 848, 1049, 892], [1059, 848, 1222, 892]],
    gift: { options: [510, 260, 1410, 640], parts: [[902, 158, 1018, 176], [585, 180, 1335, 225], [510, 260, 1410, 640], [740, 670, 1180, 712], [785, 724, 1135, 740]] },
    council: null,
  },
};

const TRAIT_ROW = 43;
const tracker = (rows: number): Box => ({ left: 12, top: 72, right: 226, bottom: 102 + rows * TRAIT_ROW });

type State = 'planning' | 'gift' | 'council';

function layout(m: Measured, state: State, traitRows: number, targets: readonly Box[]): PageLayout {
  const slot = (m.bench[1] - m.bench[0]) / 8;
  return {
    view: m.view,
    topBar: m.topBar,
    traits: state === 'council' ? null : tracker(traitRows),
    players: state === 'council' ? null : box(m.players),
    shopBar: m.shopBar,
    tiles: m.tiles.map(box),
    board: state === 'planning' ? { rows: m.rows.map(([from, to, y, hex]) => around(from, to, y, hex)), bench: around(m.bench[0], m.bench[1], m.bench[2], slot), reopen: null } : null,
    gift: state === 'gift' ? { options: box(m.gift.options), parts: m.gift.parts.map(box) } : null,
    council: state === 'council' && m.council !== null ? { cards: m.council.cards.map(box), order: m.council.order.map(box), head: m.council.head.map(box) } : null,
    targets,
  };
}

const LONGEST_LINE = 150;
const AVERAGE_CHARACTER = 6.6;
const LINE_HEIGHT = 19;

function heightOf(shape: CardShape, width: number): number {
  const text = width - (shape === 'banner' ? 48 + 14 + 14 + 150 + 26 : 24);
  const lines = Math.ceil((LONGEST_LINE * AVERAGE_CHARACTER) / text);
  if (shape === 'banner') return 22 + 16 + lines * LINE_HEIGHT + 20;
  const buttons = text >= 200 ? 30 : 64;
  return 23 + 40 + 7 + lines * LINE_HEIGHT + 7 + 18 + 7 + buttons;
}

function mustNotCover(page: PageLayout): Box[] {
  const kept = [...page.targets, ...page.tiles, { left: 0, top: page.shopBar, right: page.view.width, bottom: page.view.height }];
  if (page.council !== null) return [...page.targets, ...page.council.cards, ...page.council.order, ...page.council.head];
  kept.push({ left: 0, top: 0, right: page.view.width, bottom: page.topBar });
  if (page.traits !== null) kept.push(page.traits);
  if (page.gift !== null) kept.push(...page.gift.parts);
  if (page.board !== null) kept.push(...page.board.rows, page.board.bench);
  return kept;
}

function hardOverlap(page: PageLayout, at: { left: number; top: number; width: number; shape: CardShape }): number {
  const height = heightOf(at.shape, at.width);
  return mustNotCover(page).reduce((sum, p) => sum + overlapArea(at.left, at.top, at.left + at.width, at.top + height, p), 0);
}

function inView(page: PageLayout, at: { left: number; top: number; width: number; shape: CardShape }): boolean {
  return at.left >= 0 && at.top >= 0 && at.left + at.width <= page.view.width && at.top + heightOf(at.shape, at.width) <= page.view.height;
}

function targetsOf(m: Measured, state: State): Record<string, Box> {
  const [, , front, hex] = m.rows[3]!;
  const unitAt = (x: number, y: number): Box => ({ left: x - 44, right: x + 44, top: y - 96, bottom: y + 24 });
  if (state === 'council') return { option: box(m.council!.cards[7]!), seal: box(m.council!.order[1]!) };
  if (state === 'gift') return { ready: box(m.tiles[2]!) };
  return {
    ready: box(m.tiles[2]!),
    'board count': box(m.tiles[0]!),
    'trait row': { left: 12, top: 102, right: 226, bottom: 140 },
    'front-row unit': unitAt(m.rows[3]![0] + 3 * hex, front),
    'bench unit': unitAt(m.bench[0], m.bench[2]),
    'shop bar': { left: 0, top: m.shopBar, right: m.view.width, bottom: m.view.height },
  };
}

describe('the first game: where the lesson card goes (game-spec 12.19)', () => {
  for (const [size, m] of Object.entries(MEASURED)) {
    for (const state of ['planning', 'gift', 'council'] as const) {
      if (state === 'council' && m.council === null) continue;
      for (const [name, target] of Object.entries(targetsOf(m, state))) {
        it(`at ${size}, in ${state}, pointing at the ${name}: covers nothing protected with a short trait tracker`, () => {
          const page = layout(m, state, 1, [target]);
          const at = dockCard(docksOf(page), heightOf, protectedOf(page), page.view, target);
          expect(at.dock).toBeGreaterThanOrEqual(0);
          expect(hardOverlap(page, at)).toBe(0);
          expect([at.harm, at.softHarm]).toEqual([0, 0]);
          expect(inView(page, at)).toBe(true);
        });
      }
    }
    it(`at ${size}, in planning, with the trait tracker full: covers nothing the person needs, at worst the players list`, () => {
      for (const target of Object.values(targetsOf(m, 'planning'))) {
        const page = layout(m, 'planning', 9, [target]);
        const at = dockCard(docksOf(page), heightOf, protectedOf(page), page.view, target);
        expect(hardOverlap(page, at)).toBe(0);
        expect(inView(page, at)).toBe(true);
      }
    });
  }

  it("docks in the Council grid's empty cell, clear of every option, seal and title", () => {
    const m = MEASURED['1280x720']!;
    const page = layout(m, 'council', 0, []);
    const at = dockCard(docksOf(page), heightOf, protectedOf(page), page.view, null);
    const empty = { left: m.council!.cards[4]![0], top: m.council!.cards[5]![1] };
    expect([at.left, at.top, at.shape]).toEqual([Math.round(empty.left), Math.round(empty.top), 'column']);
    expect(at.width).toBeLessThanOrEqual(m.council!.cards[4]![2] - m.council!.cards[4]![0]);
  });

  it('takes, of the free docks, the one nearest what the lesson points at', () => {
    const m = MEASURED['1920x1080']!;
    const near = (target: Box) => {
      const page = layout(m, 'planning', 1, [target]);
      return dockCard(docksOf(page), heightOf, protectedOf(page), page.view, target);
    };
    const buyXp = { left: 14, top: 926, right: 178, bottom: 966 };
    expect([near(buyXp).shape, near(buyXp).left]).toEqual(['column', EDGE]);
    const stageTracker = { left: 900, top: 12, right: 1020, bottom: 62 };
    expect(near(stageTracker).shape).toBe('banner');
    const players = { left: 1756, top: 100, right: 1906, bottom: 140 };
    expect(near(players).left).toBeGreaterThan(m.view.width / 2);
  });

  it('with no free dock, takes the one covering least, counting the players list for little', () => {
    const view = { width: 800, height: 600 };
    const blocked: PageLayout = {
      view,
      topBar: 60,
      traits: tracker(10),
      players: { left: 640, top: 72, right: 788, bottom: 500 },
      shopBar: 560,
      tiles: [],
      board: { rows: [{ left: 230, top: 60, right: 520, bottom: 550 }], bench: { left: 230, top: 520, right: 520, bottom: 560 }, reopen: null },
      gift: null,
      council: null,
      targets: [],
    };
    const at = dockCard(docksOf(blocked), heightOf, protectedOf(blocked), view, null);
    expect(hardOverlap(blocked, at)).toBe(0);
    expect([at.harm, at.softHarm > 0]).toEqual([0, true]);
    expect(at.left + at.width).toBe(view.width - EDGE);
    expect(at.width).toBeGreaterThanOrEqual(CARD_WIDTH.column.min);
  });

  it('keeps every frame, and the rune at its top edge, inside the window', () => {
    const view = { width: 1440, height: 900 };
    const shopBar = { left: 0, top: 722, right: 1440, bottom: 900 };
    const pad = 5;
    expect(clampFrame(shopBar, pad, view, { left: 0, top: 0, right: 0, bottom: 0 })).toEqual({ left: FRAME_INSET.side, top: 722 - pad, right: 1440 - FRAME_INSET.side, bottom: 900 - FRAME_INSET.side });
    const hp = { left: 14, top: 2, right: 99, bottom: 48 };
    expect(clampFrame(hp, pad, view, { left: 0, top: 0, right: 0, bottom: 0 })).toEqual({ left: 14 - pad, top: FRAME_INSET.top, right: 99 + pad, bottom: 48 + pad });
    const inside = { left: 400, top: 300, right: 500, bottom: 340 };
    expect(clampFrame(inside, pad, view, { left: 0, top: 0, right: 0, bottom: 0 })).toEqual({ left: 400 - pad, top: 300 - pad, right: 500 + pad, bottom: 340 + pad });
  });
});
