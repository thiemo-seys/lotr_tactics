import { describe, expect, it } from 'vitest';
import { MOVE_TICKS, explore, planMove, stepTowards } from '../src/combat/movement.js';
import type { Candidate } from '../src/combat/targeting.js';
import { BOARD_HEXES, boardIndex, distance, fromOffset, hexEquals, mirror, neighbours, type Hex } from '../src/hex.js';

function o(col: number, row: number): Hex {
  return fromOffset({ col, row });
}

function freeExcept(blocked: Hex[]): (hex: Hex) => boolean {
  const taken = new Set(blocked.map(boardIndex));
  return (hex) => !taken.has(boardIndex(hex));
}

const WALL = [0, 1, 2, 3, 4, 5].map((col) => o(col, 2));

function walk(start: Hex, target: Hex, range: number, blocked: Hex[]): Hex[] {
  const path: Hex[] = [];
  let at = start;
  while (distance(at, target) > range) {
    const step = stepTowards(explore('A', at, freeExcept([...blocked, target])), target, range);
    if (step === null) throw new Error('no path');
    path.push(step);
    at = step;
  }
  return path;
}

describe('explore', () => {
  it('finds the neighbours first, in the team’s direction order, then the rest of the board', () => {
    const start = o(3, 3);
    const reach = explore('A', start, () => true);
    expect(reach.hexes.slice(0, 6)).toEqual(neighbours('A', start));
    expect(reach.firstSteps.slice(0, 6)).toEqual(neighbours('A', start));
    expect(reach.hexes).toHaveLength(BOARD_HEXES.length - 1);
    for (let i = 1; i < reach.hexes.length; i++) {
      expect(distance(start, reach.hexes[i]!)).toBeGreaterThanOrEqual(distance(start, reach.hexes[i - 1]!));
    }
  });

  it('does not walk through occupied hexes', () => {
    const reach = explore('A', o(0, 0), freeExcept(WALL));
    expect(reach.hexes.some((hex) => WALL.some((w) => hexEquals(w, hex)))).toBe(false);
    expect(reach.hexes).toHaveLength(BOARD_HEXES.length - 1 - WALL.length);
  });

  it('gives team B the mirror image of team A’s search', () => {
    for (const start of BOARD_HEXES.filter((h) => !WALL.some((w) => hexEquals(w, h)))) {
      const a = explore('A', start, freeExcept(WALL));
      const b = explore('B', mirror(start), freeExcept(WALL.map(mirror)));
      expect(b.hexes).toEqual(a.hexes.map(mirror));
      expect(b.firstSteps).toEqual(a.firstSteps.map(mirror));
    }
  });
});

describe('stepTowards', () => {
  it('takes a shortest path around blockers', () => {
    const path = walk(o(0, 0), o(0, 4), 1, WALL);
    expect(path).toHaveLength(13);
    expect(path).toContainEqual(o(6, 2));
  });

  it('stops as soon as the target is in range', () => {
    expect(walk(o(0, 0), o(0, 4), 4, [])).toHaveLength(0);
    expect(walk(o(0, 0), o(0, 7), 4, [])).toHaveLength(3);
  });

  it('returns null when no reachable hex is in range', () => {
    const reach = explore('A', o(3, 5), freeExcept([o(0, 0), o(1, 0), o(0, 1)]));
    expect(stepTowards(reach, o(0, 0), 1)).toBeNull();
    expect(stepTowards(reach, o(0, 0), 2)).not.toBeNull();
  });
});

describe('planMove', () => {
  const rules = { farthest: false };
  const enemy = (name: string, hex: Hex): Candidate & { name: string } => ({ name, hex, slot: 0, origin: 'mordor' });

  it('steps towards the target when it can', () => {
    const target = enemy('target', o(3, 7));
    const plan = planMove('A', o(3, 3), 1, target, [target], rules, freeExcept([target.hex]));
    expect(plan?.target).toBe(target);
    expect(distance(plan!.step!, o(3, 3))).toBe(1);
  });

  it('switches to an enemy it can reach when the target is walled in', () => {
    const trapped = enemy('trapped', o(6, 7));
    const guards = [enemy('guard1', o(6, 6)), enemy('guard2', o(5, 7))];
    const all = [trapped, ...guards];
    const plan = planMove('A', o(3, 3), 1, trapped, all, rules, freeExcept(all.map((e) => e.hex)));
    expect(plan?.target.name).toBe('guard1');
    expect(plan?.step).not.toBeNull();
  });

  it('switches without moving when another enemy is already in range', () => {
    const trapped = enemy('trapped', o(6, 7));
    const near = enemy('near', o(3, 4));
    const guards = [enemy('guard1', o(6, 6)), enemy('guard2', o(5, 7))];
    const all = [trapped, near, ...guards];
    const plan = planMove('A', o(3, 3), 1, trapped, all, rules, freeExcept(all.map((e) => e.hex)));
    expect(plan).toEqual({ target: near, step: null });
  });

  describe('with its target out of range (sim-spec 8, Letting go of a target)', () => {
    const plan = (team: 'A' | 'B', target: ReturnType<typeof enemy>, all: ReturnType<typeof enemy>[], more = {}) =>
      planMove(team, team === 'A' ? o(3, 3) : mirror(o(3, 3)), 1, target, all, { ...rules, ...more }, freeExcept(all.map((e) => e.hex)));

    it('lets go of a target it could reach for an enemy already in range', () => {
      const far = enemy('far', o(3, 7));
      const near = enemy('near', o(3, 4));
      expect(plan('A', far, [far, near])).toEqual({ target: near, step: null });
    });

    it('lets go for an enemy that takes fewer moves, and keeps its target when they take as many', () => {
      const target = enemy('target', o(3, 7));
      const closer = enemy('closer', o(3, 6));
      expect([distance(o(3, 3), target.hex) - 1, distance(o(3, 3), closer.hex) - 1]).toEqual([3, 2]);
      expect(plan('A', target, [target, closer])?.target).toBe(closer);
      const [left, right] = [enemy('left', o(2, 6)), enemy('right', o(4, 6))];
      expect(distance(o(3, 3), left.hex)).toBe(distance(o(3, 3), right.hex));
      expect(plan('A', left, [left, right])?.target).toBe(left);
      expect(plan('A', right, [left, right])?.target).toBe(right);
    });

    it('counts moves, not hexes: a nearer enemy behind a wall loses to a farther one in the open', () => {
      const walled = enemy('walled', o(0, 4));
      const open = enemy('open', o(6, 3));
      expect(distance(o(0, 0), walled.hex)).toBeLessThan(distance(o(0, 0), open.hex));
      const got = planMove('A', o(0, 0), 1, walled, [walled, open], rules, freeExcept([...WALL, walled.hex, open.hex]));
      expect(got?.target).toBe(open);
    });

    it('chooses the nearest, with the section 5 tie-break, among the enemies that take the fewest moves, the same for team B', () => {
      const target = enemy('target', o(3, 7));
      const [left, right] = [enemy('left', o(2, 5)), enemy('right', o(4, 5))];
      expect(distance(o(3, 3), left.hex)).toBe(distance(o(3, 3), right.hex));
      expect(plan('A', target, [target, right, left])?.target).toBe(left);
      const mirrored = [target, right, left].map((e) => ({ ...e, hex: mirror(e.hex) }));
      expect(plan('B', mirrored[0]!, mirrored)?.target.name).toBe('left');
    });

    it('chooses the nearest by hex distance when several are in range already, ahead of the section 5 tie-break', () => {
      const target = enemy('target', o(3, 7));
      const [farther, nearer] = [enemy('farther', o(2, 5)), enemy('nearer', o(4, 3))];
      expect([farther, nearer].map((e) => distance(o(3, 3), e.hex))).toEqual([2, 1]);
      const all = [target, farther, nearer];
      expect(planMove('A', o(3, 3), 2, target, all, rules, freeExcept(all.map((e) => e.hex)))).toEqual({ target: nearer, step: null });
    });

    it('goes past nearer enemies for a target it is bound to or its prey, while it can reach them', () => {
      const far = enemy('far', o(3, 7));
      const near = enemy('near', o(3, 4));
      expect(plan('A', far, [far, near], { bound: true })?.target).toBe(far);
      expect(plan('A', far, [far, near], { prey: far })?.target).toBe(far);
      const prey = enemy('prey', o(0, 7));
      expect(plan('A', far, [far, near, prey], { prey })?.target).toBe(prey);
      expect(plan('A', far, [far, near, prey], { bound: true, prey })?.target).toBe(far);
    });
  });

  describe('for a Nazgûl hunting a prey (section 12.3)', () => {
    it('switches to the enemy it would choose without the prey when the prey is walled in', () => {
      const prey = enemy('prey', o(6, 7));
      const guards = [enemy('guard1', o(6, 6)), enemy('guard2', o(5, 7))];
      const all = [prey, ...guards];
      const plan = planMove('A', o(3, 3), 1, prey, all, { farthest: false, prey }, freeExcept(all.map((e) => e.hex)));
      expect(plan?.target.name).toBe('guard1');
      expect(plan?.step).not.toBeNull();
    });

    it('switches to the prey, not the nearest enemy, when its target is walled in and the prey can be reached', () => {
      const trapped = enemy('trapped', o(6, 7));
      const guards = [enemy('guard1', o(6, 6)), enemy('guard2', o(5, 7))];
      const prey = enemy('prey', o(0, 7));
      const all = [trapped, ...guards, prey];
      expect(distance(o(3, 3), prey.hex)).toBeGreaterThan(distance(o(3, 3), guards[0]!.hex));
      const plan = planMove('A', o(3, 3), 1, trapped, all, { farthest: false, prey }, freeExcept(all.map((e) => e.hex)));
      expect(plan?.target.name).toBe('prey');
      expect(distance(plan!.step!, prey.hex)).toBeLessThan(distance(o(3, 3), prey.hex));
    });
  });

  it('waits when it can reach no enemy', () => {
    const target = enemy('target', o(3, 7));
    const plan = planMove('A', o(0, 0), 1, target, [target], rules, freeExcept([o(1, 0), o(0, 1), target.hex]));
    expect(plan).toBeNull();
  });
});

it('takes half a second per step', () => {
  expect(MOVE_TICKS).toBe(15);
});
