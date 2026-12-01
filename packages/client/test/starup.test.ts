import { BOARD_COLS, PLAYER, type OwnedUnit, type Star, type UnitId } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { STAR_UP } from '../src/look.js';
import { bellAt, drawnStar, findMerges, newStarUpFrame, shardShare, starUpInto, starUpLength, StarUps, type PlayerUnits, type Seeing, type StarUp } from '../src/starup.js';

// Star-ups (docs/viewer-spec.md section 4, Star-up).

const BOARD_SIZE = BOARD_COLS * 4;

function unit(id: number, unitId: UnitId, star: Star = 1): OwnedUnit {
  return { id, unitId, star, items: [] };
}

/** A view of a player: units on board slots (row * columns + column) and bench slots. */
function view(seat: number, board: Record<number, OwnedUnit> = {}, bench: Record<number, OwnedUnit> = {}): PlayerUnits {
  return {
    seat,
    board: Array.from({ length: BOARD_SIZE }, (_, i) => board[i] ?? null),
    bench: Array.from({ length: PLAYER.benchSize }, (_, i) => bench[i] ?? null),
  };
}

const PLANNING: Seeing = { benchOnly: false, calm: false, still: false };
const FIGHT: Seeing = { benchOnly: true, calm: true, still: false };

/** A star-up as `StarUps` starts one, at time 0. */
function starUp(to: Star, options: Partial<StarUp> = {}): StarUp {
  return { id: 1, unitId: 'gimli', from: (to - 1) as Star, to, place: { bench: 0 }, spent: [], start: 0, calm: false, still: false, rung: false, ...options };
}

function at(s: StarUp, time: number) {
  return starUpInto(newStarUpFrame(), s, time);
}

describe('finding merges', () => {
  it('finds the kept copy by its id, and its spent copies by unit, star level and place', () => {
    const before = view(0, { 3: unit(1, 'gimli'), 9: unit(2, 'gimli') }, { 0: unit(3, 'gimli'), 1: unit(4, 'legolas') });
    const after = view(0, { 3: unit(1, 'gimli', 2) }, { 1: unit(4, 'legolas') });
    expect(findMerges(before, after)).toEqual([
      {
        id: 1,
        unitId: 'gimli',
        from: 1,
        to: 2,
        place: { col: 3, row: 0 },
        spent: [
          { id: 2, star: 1, place: { col: 2, row: 1 } },
          { id: 3, star: 1, place: { bench: 0 } },
        ],
      },
    ]);
  });

  it('takes a copy that was never on the board or bench, as one bought, from outside them', () => {
    const before = view(0, {}, { 0: unit(1, 'frodo'), 4: unit(2, 'frodo') });
    const after = view(0, {}, { 0: unit(1, 'frodo', 2) });
    expect(findMerges(before, after)[0]!.spent).toEqual([
      { id: 2, star: 1, place: { bench: 4 } },
      { id: null, star: 1, place: null },
    ]);
  });

  it('plays a cascade, 1★ to 3★, as one 3★ star-up with the shards of every spent copy', () => {
    const before = view(0, { 0: unit(1, 'aragorn', 2), 1: unit(2, 'aragorn', 2) }, { 0: unit(3, 'aragorn'), 1: unit(4, 'aragorn') });
    const after = view(0, {}, { 0: unit(3, 'aragorn', 3) });
    const merges = findMerges(before, after);
    expect(merges).toHaveLength(1);
    expect(merges[0]).toMatchObject({ id: 3, from: 1, to: 3 });
    // A 3★ is nine 1★ copies: the kept one, two 2★ copies, another 1★ and one bought.
    expect(merges[0]!.spent.map((c) => [c.id, c.star])).toEqual([
      [1, 2],
      [2, 2],
      [4, 1],
      [null, 1],
    ]);
  });

  it('finds no merge between views of different players, nor where nothing went up', () => {
    const before = view(0, {}, { 0: unit(1, 'gimli'), 1: unit(2, 'gimli') });
    expect(findMerges(before, view(1, {}, { 0: unit(1, 'gimli', 2) }))).toEqual([]);
    // A sale, a move and a new unit are no merge.
    expect(findMerges(before, view(0, { 5: unit(1, 'gimli') }, { 3: unit(9, 'sam') }))).toEqual([]);
  });

  it('shares the copies gone between two kept copies of the same unit, in the order of their places', () => {
    const before = view(0, { 0: unit(1, 'gimli'), 1: unit(2, 'gimli') }, { 0: unit(3, 'gimli'), 1: unit(4, 'gimli'), 2: unit(5, 'gimli'), 3: unit(6, 'gimli') });
    const after = view(0, { 0: unit(1, 'gimli', 2) }, { 1: unit(4, 'gimli', 2) });
    const merges = findMerges(before, after);
    expect(merges.map((m) => [m.id, m.spent.map((c) => c.id)])).toEqual([
      [1, [2, 3]],
      [4, [5, 6]],
    ]);
  });
});

describe('playing star-ups', () => {
  it('starts a merge as its view is drawn, with no star-up for the first view, another player or a new game', () => {
    const starUps = new StarUps();
    starUps.see(view(0, {}, { 0: unit(1, 'gimli'), 1: unit(2, 'gimli') }), 10, PLANNING);
    expect(starUps.list).toEqual([]);
    starUps.see(view(0, {}, { 0: unit(1, 'gimli', 2) }), 11, PLANNING);
    expect(starUps.list).toMatchObject([{ id: 1, from: 1, to: 2, start: 11, calm: false }]);

    // Turning to another player's board stops it, and turning back is no merge.
    starUps.see(view(3, {}, { 0: unit(7, 'sam') }), 11.1, PLANNING);
    expect(starUps.list).toEqual([]);
    starUps.see(view(0, {}, { 0: unit(1, 'gimli', 3) }), 11.2, PLANNING);
    expect(starUps.list).toEqual([]);

    // A new game forgets the last view.
    starUps.forget();
    starUps.see(view(0, {}, { 0: unit(1, 'gimli', 2) }), 12, PLANNING);
    expect(starUps.list).toEqual([]);
  });

  it('plays merges that waited for the fight phase once the planning board is up, 0.25 s apart in place order', () => {
    const starUps = new StarUps();
    const planned = view(0, { 9: unit(1, 'gimli'), 2: unit(2, 'legolas') }, { 0: unit(3, 'gimli'), 1: unit(4, 'gimli'), 2: unit(5, 'legolas'), 3: unit(6, 'legolas') });
    starUps.see(planned, 0, PLANNING);
    // While the fight is on screen, only the bench is drawn: the merges made as the fight phase
    // ends, kept on the board, wait.
    const merged = view(0, { 9: unit(1, 'gimli', 2), 2: unit(2, 'legolas', 2) }, {});
    starUps.see(merged, 30, FIGHT);
    expect(starUps.list).toEqual([]);
    starUps.see(merged, 31, FIGHT);
    expect(starUps.list).toEqual([]);
    starUps.see(merged, 40, PLANNING);
    // Row 0 (Legolas, column 2) comes before row 1 (Gimli, column 2).
    expect(starUps.list.map((s) => [s.id, s.start])).toEqual([
      [2, 40],
      [1, 40 + STAR_UP.stagger],
    ]);
    expect(starUps.list[1]!.spent.map((c) => c.place)).toEqual([{ bench: 0 }, { bench: 1 }]);
  });

  it('plays a merge on the bench while a fight plays at once, without shake or hit-stop', () => {
    const starUps = new StarUps();
    starUps.see(view(0, { 0: unit(9, 'sam') }, { 0: unit(1, 'gimli', 2), 1: unit(2, 'gimli', 2) }), 0, FIGHT);
    starUps.see(view(0, { 0: unit(9, 'sam') }, { 0: unit(1, 'gimli', 3) }), 5, FIGHT);
    const [s] = starUps.list;
    expect(s).toMatchObject({ id: 1, to: 3, calm: true, start: 5 });
    for (let t = 5; t < 5 + starUpLength(s!); t += 0.01) {
      const f = at(s!, t);
      expect(f.shake).toBe(0);
      expect(f.held).toBe(0);
    }
    // The shell cracks off on time, with nothing held.
    expect(bellAt(s!)).toBe(STAR_UP.crack.at);
  });

  it('carries a star-up on when the view is drawn again, stops it when its kept copy is gone, and starts a new one when it merges again', () => {
    const starUps = new StarUps();
    starUps.see(view(0, {}, { 0: unit(1, 'gimli'), 1: unit(2, 'gimli'), 2: unit(5, 'frodo') }), 0, PLANNING);
    starUps.see(view(0, {}, { 0: unit(1, 'gimli', 2), 2: unit(5, 'frodo') }), 1, PLANNING);
    // A unit moved: the star-up goes on, where it now stands.
    starUps.see(view(0, { 4: unit(1, 'gimli', 2) }, { 2: unit(5, 'frodo') }), 1.2, PLANNING);
    expect(starUps.list).toMatchObject([{ id: 1, start: 1 }]);
    expect(drawnStar(starUps.of(1), 2, 1.3, newStarUpFrame())).toBe(1);
    expect(drawnStar(starUps.of(1), 2, 1 + STAR_UP.swap, newStarUpFrame())).toBe(2);

    // Merged again, into a 3★: a new star-up.
    starUps.see(view(0, { 4: unit(1, 'gimli', 2), 5: unit(3, 'gimli', 2), 6: unit(4, 'gimli', 2) }, { 2: unit(5, 'frodo') }), 1.25, PLANNING);
    starUps.see(view(0, { 4: unit(1, 'gimli', 3) }, { 2: unit(5, 'frodo') }), 1.3, PLANNING);
    expect(starUps.list).toMatchObject([{ id: 1, from: 2, to: 3, start: 1.3 }]);

    // Sold: it stops.
    starUps.see(view(0, {}, { 2: unit(5, 'frodo') }), 1.4, PLANNING);
    expect(starUps.list).toEqual([]);
  });

  it('ends a star-up dragged, and drops each once it is over', () => {
    const starUps = new StarUps();
    starUps.see(view(0, {}, { 0: unit(1, 'gimli'), 1: unit(2, 'gimli') }), 0, PLANNING);
    starUps.see(view(0, {}, { 0: unit(1, 'gimli', 2) }), 1, PLANNING);
    starUps.end(1);
    expect(starUps.of(1)).toBeUndefined();
    starUps.see(view(0, {}, { 0: unit(1, 'gimli', 2), 1: unit(3, 'sam'), 2: unit(4, 'sam') }), 2, PLANNING);
    starUps.see(view(0, {}, { 0: unit(1, 'gimli', 2), 1: unit(3, 'sam', 2) }), 3, PLANNING);
    const length = starUpLength(starUps.of(3)!);
    starUps.update(3 + length - 0.01);
    expect(starUps.list).toHaveLength(1);
    starUps.update(3 + length + 0.001);
    expect(starUps.list).toEqual([]);
  });

  it('rings each bell once, at a 2★ swap and as a 3★ shell cracks off after its hit-stop, and none for another player', () => {
    const starUps = new StarUps();
    const bells: Star[] = [];
    const before = view(0, {}, { 0: unit(1, 'gimli'), 1: unit(2, 'gimli'), 3: unit(5, 'sam', 2), 4: unit(6, 'sam', 2), 5: unit(7, 'sam', 2) });
    const after = view(0, {}, { 0: unit(1, 'gimli', 2), 3: unit(5, 'sam', 3) });
    starUps.hear(before);
    starUps.see(before, 0, PLANNING);
    starUps.hear(after);
    starUps.see(after, 1, PLANNING);
    const [two, three] = starUps.list;
    expect(two).toMatchObject({ to: 2, start: 1 });
    expect(three).toMatchObject({ to: 3, start: 1 + STAR_UP.stagger });
    expect(bellAt(two!)).toBe(STAR_UP.swap);
    expect(bellAt(three!)).toBeCloseTo(STAR_UP.crack.at + STAR_UP.crack.hitStop);
    expect(starUps.bellsInto(bells, 1 + STAR_UP.swap - 0.01)).toEqual([]);
    expect(starUps.bellsInto(bells, 1 + STAR_UP.swap)).toEqual([2]);
    expect(starUps.bellsInto(bells, 1.25 + STAR_UP.crack.at + 0.05)).toEqual([]);
    expect(starUps.bellsInto(bells, 1.25 + STAR_UP.crack.at + STAR_UP.crack.hitStop + 0.001)).toEqual([3]);
    expect(starUps.bellsInto(bells, 5)).toEqual([]);

    // Another player's merges ring nothing: only the person's own views owe bells.
    const quiet = new StarUps();
    const other = PLANNING;
    quiet.hear(view(0, {}, { 0: unit(9, 'sam') }));
    quiet.see(view(4, {}, { 0: unit(1, 'gimli'), 1: unit(2, 'gimli') }), 0, other);
    quiet.see(view(4, {}, { 0: unit(1, 'gimli', 2) }), 1, other);
    expect(quiet.list).toHaveLength(1);
    expect(quiet.bellsInto(bells, 3)).toEqual([]);
  });

  it("rings the person's own merge once, at once, while another player's star-up with the same kept copy id plays", () => {
    const starUps = new StarUps();
    const bells: Star[] = [];
    const other = PLANNING;
    starUps.hear(view(0, {}, { 0: unit(1, 'frodo'), 1: unit(2, 'frodo') }));
    starUps.see(view(4, {}, { 0: unit(1, 'gimli'), 1: unit(2, 'gimli') }), 0, other);
    starUps.hear(view(0, {}, { 0: unit(1, 'frodo', 2) }));
    starUps.see(view(4, {}, { 0: unit(1, 'gimli', 2) }), 1, other);
    expect(starUps.of(1)).toMatchObject({ unitId: 'gimli' });
    expect(starUps.bellsInto(bells, 1)).toEqual([2]);
    expect(starUps.bellsInto(bells, 1 + STAR_UP.swap)).toEqual([]);
  });

  it('rings a merge held back for the planning board at its swap once the board is drawn, once', () => {
    const starUps = new StarUps();
    const bells: Star[] = [];
    const planned = view(0, { 9: unit(1, 'gimli') }, { 0: unit(3, 'gimli'), 1: unit(4, 'gimli') });
    starUps.hear(planned);
    starUps.see(planned, 0, PLANNING);
    const merged = view(0, { 9: unit(1, 'gimli', 2) }, {});
    starUps.hear(merged);
    starUps.see(merged, 30, FIGHT);
    expect(starUps.bellsInto(bells, 35)).toEqual([]);
    starUps.hear(merged);
    starUps.see(merged, 40, PLANNING);
    expect(starUps.bellsInto(bells, 40 + STAR_UP.swap - 0.01)).toEqual([]);
    expect(starUps.bellsInto(bells, 40 + STAR_UP.swap + 1e-9)).toEqual([2]);
    expect(starUps.bellsInto(bells, 45)).toEqual([]);
  });

  it('turns a star-up started in planning calm as a fight starts, if its hit-stop has not begun', () => {
    const starUps = new StarUps();
    const bench = { 0: unit(1, 'gimli', 2), 1: unit(2, 'gimli', 2), 2: unit(3, 'gimli', 2), 3: unit(5, 'sam', 2), 4: unit(6, 'sam', 2), 5: unit(7, 'sam', 2) };
    starUps.see(view(0, {}, bench), 0, PLANNING);
    starUps.see(view(0, {}, { 0: unit(1, 'gimli', 3), 3: unit(5, 'sam', 3) }), 1, PLANNING);
    const [early, late] = starUps.list;
    expect(late!.start).toBe(1 + STAR_UP.stagger);
    // The fight starts with Gimli's shell cracked and Sam's not yet.
    const now = 1 + STAR_UP.crack.at + STAR_UP.crack.hitStop + 0.01;
    starUps.see(view(0, {}, { 0: unit(1, 'gimli', 3), 3: unit(5, 'sam', 3) }), now, FIGHT);
    expect(early!.calm).toBe(false);
    expect(late!.calm).toBe(true);
    expect(bellAt(late!)).toBe(STAR_UP.crack.at);

    // One the fight finds inside its hit-stop keeps it, so it doesn't jump.
    const held = new StarUps();
    held.see(view(0, {}, bench), 0, PLANNING);
    held.see(view(0, {}, { 0: unit(1, 'gimli', 3), 3: unit(5, 'sam', 3) }), 1, PLANNING);
    const [first, second] = held.list;
    held.see(view(0, {}, { 0: unit(1, 'gimli', 3), 3: unit(5, 'sam', 3) }), 1 + STAR_UP.crack.at + STAR_UP.crack.hitStop / 2, FIGHT);
    expect(first!.calm).toBe(false);
    expect(second!.calm).toBe(true);
    expect(at(first!, 1 + STAR_UP.crack.at + STAR_UP.crack.hitStop / 2).held).toBeGreaterThan(0);
  });

  it('rings the bell of a star-up ended before its swap, once', () => {
    const starUps = new StarUps();
    const bells: Star[] = [];
    const before = view(0, {}, { 0: unit(1, 'gimli'), 1: unit(2, 'gimli') });
    const after = view(0, {}, { 0: unit(1, 'gimli', 2) });
    for (const [v, t] of [[before, 0], [after, 1]] as const) {
      starUps.hear(v);
      starUps.see(v, t, PLANNING);
    }
    expect(starUps.bellsInto(bells, 1.1)).toEqual([]);
    // Picked up before its swap.
    starUps.end(1);
    expect(starUps.bellsInto(bells, 1.2)).toEqual([2]);
    expect(starUps.bellsInto(bells, 1 + STAR_UP.swap)).toEqual([]);
  });

  it("rings the person's merges made while another player's board is drawn, and those that waited for a board that never came", () => {
    const starUps = new StarUps();
    const bells: Star[] = [];
    const planned = view(0, { 9: unit(1, 'gimli') }, { 0: unit(3, 'gimli'), 1: unit(4, 'gimli') });
    starUps.hear(planned);
    starUps.see(planned, 0, PLANNING);
    // Merged as the fight phase ends, kept on the board: it waits for the planning board.
    const merged = view(0, { 9: unit(1, 'gimli', 2) }, {});
    starUps.hear(merged);
    starUps.see(merged, 30, FIGHT);
    expect(starUps.bellsInto(bells, 30.1)).toEqual([]);
    // Planning opens on another player's board: no star-up, and the bell rings at once.
    starUps.hear(merged);
    starUps.see(view(5, {}, { 0: unit(8, 'sam') }), 40, PLANNING);
    expect(starUps.bellsInto(bells, 40)).toEqual([2]);

    // A merge made while that board stays on screen rings at once too.
    const again = view(0, { 9: unit(1, 'gimli', 2) }, { 0: unit(6, 'frodo'), 1: unit(7, 'frodo') });
    starUps.hear(again);
    expect(starUps.bellsInto(bells, 41)).toEqual([]);
    starUps.hear(view(0, { 9: unit(1, 'gimli', 2) }, { 0: unit(6, 'frodo', 2) }));
    expect(starUps.bellsInto(bells, 42)).toEqual([2]);
    expect(starUps.bellsInto(bells, 43)).toEqual([]);
  });

  it('holds the merges on the bench made as the fight phase ends with those on the board, so the board plays first', () => {
    const starUps = new StarUps();
    const planned = view(0, { 2: unit(1, 'gimli') }, { 0: unit(3, 'gimli'), 1: unit(4, 'gimli'), 2: unit(5, 'sam'), 3: unit(6, 'sam'), 4: unit(7, 'sam') });
    starUps.see(planned, 0, PLANNING);
    const merged = view(0, { 2: unit(1, 'gimli', 2) }, { 2: unit(5, 'sam', 2) });
    starUps.see(merged, 30, FIGHT);
    expect(starUps.list).toEqual([]);
    starUps.see(merged, 30, PLANNING);
    expect(starUps.list.map((s) => [s.id, s.start, s.calm])).toEqual([
      [1, 30, false],
      [5, 30 + STAR_UP.stagger, false],
    ]);
  });

  it('rings the bell of a merge whose kept copy merges again before it rings, at once', () => {
    const starUps = new StarUps();
    const bells: Star[] = [];
    const views = [
      view(0, { 0: unit(1, 'gimli') }, { 0: unit(2, 'gimli'), 1: unit(3, 'gimli', 2), 2: unit(4, 'gimli', 2) }),
      view(0, { 0: unit(1, 'gimli', 2) }, { 1: unit(3, 'gimli', 2), 2: unit(4, 'gimli', 2) }),
      view(0, { 0: unit(1, 'gimli', 3) }, {}),
    ];
    views.forEach((v, i) => {
      starUps.hear(v);
      starUps.see(v, i * 0.1, PLANNING);
    });
    expect(starUps.bellsInto(bells, 0.25)).toEqual([2]);
    const three = starUps.of(1)!;
    expect(starUps.bellsInto(bells, three.start + bellAt(three) - 0.01)).toEqual([]);
    expect(starUps.bellsInto(bells, three.start + bellAt(three) + 0.001)).toEqual([3]);
    expect(starUps.bellsInto(bells, 10)).toEqual([]);
  });

  it('starts star-ups found by views one after another 0.25 s apart too', () => {
    const starUps = new StarUps();
    starUps.see(view(0, {}, { 0: unit(1, 'gimli'), 1: unit(2, 'gimli'), 2: unit(3, 'sam'), 3: unit(4, 'sam') }), 0, PLANNING);
    starUps.see(view(0, {}, { 0: unit(1, 'gimli', 2), 2: unit(3, 'sam'), 3: unit(4, 'sam') }), 5, PLANNING);
    starUps.see(view(0, {}, { 0: unit(1, 'gimli', 2), 2: unit(3, 'sam', 2) }), 5.1, PLANNING);
    expect(starUps.list.map((s) => [s.id, s.start])).toEqual([
      [1, 5],
      [3, 5 + STAR_UP.stagger],
    ]);
  });
});

describe('a star-up at a time', () => {
  it('at 2★: shards arc in, the kept copy braces and glows, then swaps with a flash, a ring and the medallion turning', () => {
    const s = starUp(2, { spent: [{ id: 2, star: 1, place: { bench: 1 } }, { id: null, star: 1, place: null }] });
    const start = at(s, 0);
    expect(start).toMatchObject({ star: 1, badge: 1, squash: 0, glow: 0, flash: -1, gathering: true, shell: -1 });
    // Each shard sets off within 0.12 s and lands 0.4 s later.
    for (let i = 0; i < STAR_UP.shards[2]; i++) {
      expect(shardShare(s, STAR_UP.shards.delay + 0.001, 0, i)).toBeGreaterThanOrEqual(0);
      expect(shardShare(s, STAR_UP.shards.delay + STAR_UP.shards.seconds[2], 1, i)).toBe(-1);
    }
    expect(at(s, STAR_UP.shards.delay + STAR_UP.shards.seconds[2]).gathering).toBe(false);

    // Braced by 0.56 s: squashed 14%, glowing.
    const braced = at(s, STAR_UP.brace.at + STAR_UP.brace.seconds);
    expect(braced.squash).toBeCloseTo(STAR_UP.brace.squash);
    expect(braced.glow).toBeCloseTo(STAR_UP.brace.glow);
    expect(braced.star).toBe(1);

    // The swap: the new model, the flash, the ring, and the medallion turning towards edge-on.
    const swap = at(s, STAR_UP.swap + 0.05);
    expect(swap).toMatchObject({ star: 2, badge: 1 });
    expect(swap.flash).toBeGreaterThan(0);
    expect(swap.rings[0]).toBeGreaterThan(0);
    expect(swap.rings[1]).toBe(-1);
    expect(swap.medalTurn).toBeGreaterThan(0);
    // Edge-on halfway through its turn, it shows the new badge, with its rays.
    const turned = at(s, STAR_UP.swap + STAR_UP.medal.seconds[2] / 2 + 0.01);
    expect(turned.badge).toBe(2);
    expect(turned.rays).toBeGreaterThan(0.9);
    // It springs up 14% past its height before it settles.
    let stretched = 0;
    for (let t = STAR_UP.swap; t < STAR_UP.swap + STAR_UP.spring.seconds; t += 0.005) stretched = Math.min(stretched, at(s, t).squash);
    expect(stretched).toBeCloseTo(-STAR_UP.spring[2].up, 2);
    // No shell, pillar or shake at 2★.
    for (let t = 0; t < starUpLength(s); t += 0.02) {
      const f = at(s, t);
      expect(f.shell).toBe(-1);
      expect(f.pillar).toBe(-1);
      expect(f.shake).toBe(0);
    }
    const end = at(s, starUpLength(s) + 1e-9);
    expect(end).toMatchObject({ star: 2, badge: 2, squash: 0, glow: 0, medalTurn: 0, medalPop: 1, rays: 0, flash: -1 });
  });

  it('at 3★: the shell closes, one hammer blow, a hit-stop, then it cracks off under a pillar', () => {
    const s = starUp(3, { spent: [{ id: 2, star: 2, place: { bench: 1 } }] });
    expect(at(s, STAR_UP.shell.at - 0.01).shell).toBe(-1);
    const closing = at(s, STAR_UP.shell.at + STAR_UP.shell.seconds / 2);
    expect(closing.shell).toBeLessThan(STAR_UP.shell.from);
    expect(closing.shell).toBeGreaterThan(STAR_UP.shell.to);
    expect(closing.shellOpacity).toBeCloseTo(0.5);
    const closed = at(s, STAR_UP.shell.at + STAR_UP.shell.seconds + 0.06);
    expect(closed.shell).toBeCloseTo(STAR_UP.shell.to);
    expect(closed.shellOpacity).toBe(1);
    expect(closed.star).toBe(2);

    // The hammer blow: sparks, a pulse, a squash and a small shake.
    const blow = at(s, STAR_UP.blow.at + 0.05);
    expect(blow.sparks).toBeCloseTo(0.05);
    expect(blow.shellGlow).toBeGreaterThan(closed.shellGlow);
    expect(blow.squash).toBeGreaterThan(0);
    expect(blow.shake).toBeGreaterThan(0);
    expect(blow.shake).toBeLessThanOrEqual(STAR_UP.blow.shake);

    // The hit-stop holds it all where it is, the shell still on.
    const { at: crack, hitStop } = STAR_UP.crack;
    const held = at(s, crack + hitStop / 2);
    expect(held.local).toBe(crack);
    expect(held.held).toBeCloseTo(hitStop / 2);
    expect(held).toMatchObject({ star: 2, badge: 2, crack: -1, pillar: -1 });
    expect(held.shell).toBeGreaterThan(0);
    expect(at(s, crack + hitStop - 0.001).star).toBe(2);

    // Then it cracks off: the new model, its shards, the pillar, two rings and a bigger shake.
    const cracked = at(s, crack + hitStop + 0.05);
    expect(cracked).toMatchObject({ star: 3, shell: -1 });
    expect(cracked.held).toBeCloseTo(hitStop);
    expect(cracked.crack).toBeGreaterThan(0);
    expect(cracked.pillar).toBeGreaterThan(0);
    expect(cracked.rings[0]).toBeGreaterThan(0);
    expect(cracked.rings[1]).toBe(-1);
    expect(at(s, crack + hitStop + STAR_UP.rings.gap + 0.02).rings[1]).toBeGreaterThan(0);
    expect(cracked.shake).toBeGreaterThan(STAR_UP.blow.shake);
    expect(cracked.medalTurn).toBeGreaterThan(0);
    // The medallion turns a full turn and a quarter before it swaps the badge.
    expect(at(s, crack + hitStop + STAR_UP.medal.seconds[3] / 2 - 0.001).medalTurn).toBeCloseTo(450, -1);
    expect(at(s, crack + hitStop + STAR_UP.medal.seconds[3] / 2 + 0.001).badge).toBe(3);
    expect(starUpLength(s)).toBeCloseTo(crack + hitStop + STAR_UP.pillar.seconds);
  });

  it('under reduced motion, fades the old model out as the new one fades in, with the medallion swapped, and nothing else', () => {
    for (const to of [2, 3] as const) {
      const s = starUp(to, { still: true, spent: [{ id: 2, star: 1, place: { bench: 1 } }] });
      expect(starUpLength(s)).toBe(STAR_UP.still.seconds);
      expect(bellAt(s)).toBe(0);
      const half = at(s, STAR_UP.still.seconds / 2);
      expect(half).toMatchObject({ star: to, badge: to, gathering: false, shell: -1, flash: -1, pillar: -1, crack: -1, sparks: -1, squash: 0, shake: 0, held: 0, medalTurn: 0, rays: 0 });
      expect(half.oldFade).toBeCloseTo(0.5);
      expect(half.newFade).toBeCloseTo(0.5);
      expect(half.rings).toEqual([-1, -1]);
    }
  });

  it('draws a star-up waiting its turn as it was', () => {
    const s = starUp(2, { start: 1 });
    expect(at(s, 0.9)).toMatchObject({ star: 1, badge: 1, gathering: false, squash: 0, flash: -1 });
  });
});
