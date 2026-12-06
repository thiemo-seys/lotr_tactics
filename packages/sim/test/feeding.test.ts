// Roster slice B's feeding the carry, the Sage trait (docs/design.md section 4, Feeding the carry;
// docs/sim-spec.md sections 3, 10.6, 12.3 and 14, the `feed` event and `fedUnitOf`), and the "Feeding
// the carry" item of section 15's roster slice B tests.
//
// When a Sage's cast goes off at its release, with the Sage trait active (2 / 4 / 6), the living
// non-summon non-Sage ally holding the most items gains 10 / 20 / 35 mana; ties to the higher cost,
// then star level, then max Health at the start of the fight, then the lower action slot.
//
// Written from the spec before the build: the new ids, the `feed` event and `fedUnitOf` are read
// through casts so that this file compiles before the data and the types have them.
//
// Gríma (cost 1 Support, Isengard, Sorcerer and Sage) casts Wormtongue on tick 1 with a 0.5 s wind-up:
// it goes off on 16, when the feeding comes. Galadriel is the second Sage. Every other unit is stunned,
// so the mana of the units fed comes only from the trait.
//
// Boards are given in board coordinates: `b` places a team B unit by its board hex (sim-spec 5).

import { describe, expect, it } from 'vitest';
import { Fight, type CombatInput, type PlacedUnit, type UnitState } from '../src/combat/combat.js';
import type { CombatEvent } from '../src/combat/events.js';
import type { GiftId } from '../src/data/gifts.js';
import type { ItemId } from '../src/data/items.js';
import type { UnitId } from '../src/data/units.js';
import { fromOffset } from '../src/hex.js';
import * as sim from '../src/index.js';
import type { Star, Team } from '../src/types.js';
import { input, ofType, placed, stepTo } from './helpers.js';

const a = (unitId: string, col: number, row: number, items: readonly ItemId[] = [], star: Star = 1): PlacedUnit => placed(unitId as UnitId, col, row, star, items);
const b = (unitId: string, col: number, row: number, items: readonly ItemId[] = [], star: Star = 1): PlacedUnit => placed(unitId as UnitId, 6 - col, 7 - row, star, items);

/** A `feed` event (sim-spec 14): `unit`, a Sage whose cast went off, fed `target` `amount` mana. */
interface Feed {
  readonly type: 'feed';
  readonly tick: number;
  readonly unit: number;
  readonly target: number;
  readonly amount: number;
}

const feedsOf = (events: readonly CombatEvent[]): Feed[] => events.filter((e) => (e as { readonly type: string }).type === 'feed') as unknown as Feed[];

/** `fedUnitOf` (sim-spec 14), exported from the package with roster slice B. */
const fedUnitOf = (units: readonly PlacedUnit[], gifts: readonly GiftId[], pits?: number): number | null =>
  (sim as unknown as { fedUnitOf: (units: readonly PlacedUnit[], gifts: readonly GiftId[], pits?: number) => number | null }).fedUnitOf(units, gifts, pits);

function unitOf(fight: Fight, unitId: string, team: Team): UnitState {
  return fight.state.units.find((u) => u.unitId === unitId && u.team === team)!;
}

function stunUntil(fight: Fight, unit: UnitState, tick: number): void {
  fight.applyStatus(unit.id, unit.id, { kind: 'stun', seconds: (tick - fight.tick) / 30 });
}

function fill(unit: UnitState): void {
  Object.assign(unit, { mana: unit.base.maxMana });
}

/** Gríma on (3, 1) and Galadriel on (0, 0), the two Sages, with `allies`, against Gimli on (3, 4). */
const SAGES = [a('grima', 3, 1), a('galadriel', 0, 0)];

/**
 * A fight with Gríma at full mana; every other unit is stunned until `free[unitId]` or 400, and the
 * fight's input can be changed with `extra`.
 */
function feeding(A: readonly PlacedUnit[], options: { B?: readonly PlacedUnit[]; free?: Readonly<Record<string, number>>; extra?: Partial<CombatInput> & { pits?: { A: number; B: number } } } = {}) {
  const fight = new Fight({ ...input(A, options.B ?? [b('gimli', 3, 4)]), ...options.extra } as CombatInput);
  const grima = unitOf(fight, 'grima', 'A');
  for (const unit of fight.state.units) if (unit !== grima) stunUntil(fight, unit, options.free?.[unit.unitId] ?? 400);
  fill(grima);
  return { fight, grima };
}

/** The unit of team A on board hex (col, row). */
function onHex(fight: Fight, col: number, row: number): UnitState {
  const hex = fromOffset({ col, row });
  return fight.state.units.find((u) => u.team === 'A' && u.hex.q === hex.q && u.hex.r === hex.r)!;
}

describe('feeding the carry: whom it feeds (sim-spec 12.3)', () => {
  it('feeds the non-Sage ally with the most items 10 mana at the release, with a `feed` event', () => {
    // Haldir (cost 1, 2 items) against Balin (cost 2, 1 item): Haldir, from 0 mana to 10.
    const { fight, grima } = feeding([...SAGES, a('haldir', 1, 1, ['blade', 'bow']), a('balin', 5, 1, ['mail'])]);
    const haldir = unitOf(fight, 'haldir', 'A');
    const events = stepTo(fight, 15);
    expect(feedsOf(events)).toEqual([]);
    events.push(...stepTo(fight, 16));
    expect(feedsOf(events)).toEqual([{ type: 'feed', tick: 16, unit: grima.id, target: haldir.id, amount: 10 }]);
    expect(haldir.mana).toBe(10);
  });

  it('comes after the effects that land at the release', () => {
    const { fight } = feeding([...SAGES, a('haldir', 1, 1, ['blade'])]);
    const tick16 = stepTo(fight, 16).filter((e) => e.tick === 16).map((e) => e.type as string);
    expect(tick16.indexOf('damage')).toBeGreaterThanOrEqual(0);
    expect(tick16.indexOf('damage')).toBeLessThan(tick16.indexOf('feed'));
  });

  it.each([
    // [what breaks the tie, allies, the fed unit's id and board hex]
    // The same number of items: the higher cost, Balin (2) over Beregond (1).
    ['cost', [a('beregond', 1, 1, ['blade']), a('balin', 5, 1, ['mail'])], [5, 1]],
    // The same items and cost: the higher star level.
    ['star level', [a('hama', 1, 1, ['blade']), a('beregond', 5, 1, ['blade'], 2)], [5, 1]],
    // No items, cost 1 and 1★ each: the higher max Health, Beregond (Tank, 650) over Haldir (Archer, 450).
    ['max Health', [a('haldir', 1, 1), a('beregond', 5, 1)], [5, 1]],
    // Two copies of Beregond: the lower action slot, the one in front (sim-spec 6.3).
    ['action slot', [a('beregond', 5, 2), a('beregond', 1, 3)], [1, 3]],
  ] as const)('breaks a tie of items by %s', (_, allies, [col, row]) => {
    const { fight, grima } = feeding([...SAGES, ...allies]);
    const fed = onHex(fight, col, row);
    expect(feedsOf(stepTo(fight, 16))).toEqual([{ type: 'feed', tick: 16, unit: grima.id, target: fed.id, amount: 10 }]);
  });

  it('chooses among the units living at the release, wherever they stand', () => {
    // Haldir, with 2 items, on (6, 3) on 1 Health: Beregond on team B, on (6, 4) next to him, strikes
    // him on 1, and the blow lands on 8. On 16 Balin, with 1 item, far off on (0, 3), is fed.
    const { fight, grima } = feeding([...SAGES, a('haldir', 6, 3, ['blade', 'bow']), a('balin', 0, 3, ['mail'])], {
      B: [b('gimli', 3, 4), b('beregond', 6, 4)],
      free: { beregond: 1 },
    });
    const [haldir, balin] = [unitOf(fight, 'haldir', 'A'), unitOf(fight, 'balin', 'A')];
    Object.assign(haldir, { health: 1 });
    const events = stepTo(fight, 16);
    expect(ofType(events, 'death').map((e) => [e.tick, e.unit])).toEqual([[8, haldir.id]]);
    expect(feedsOf(events)).toEqual([{ type: 'feed', tick: 16, unit: grima.id, target: balin.id, amount: 10 }]);
  });

  it('feeds no Sage, and nothing with no non-Sage ally alive', () => {
    const { fight } = feeding(SAGES);
    expect(feedsOf(stepTo(fight, 40))).toEqual([]);
  });

  it('never feeds a summon', () => {
    // Shagrat and the Mouth of Sauron are two Mordor units, so a grunt spawns next to Shagrat, the
    // first in action order, on (4, 3). Gríma and the Mouth are the Sages. Shagrat, on 1 Health, is
    // struck by Beregond on (3, 4) on 1, the blow landing on 8: on 16 only the grunt is left.
    const { fight } = feeding([a('grima', 3, 1), a('mouth-of-sauron', 3, 0), a('shagrat', 3, 3)], { B: [b('beregond', 3, 4)], free: { beregond: 1 } });
    const shagrat = unitOf(fight, 'shagrat', 'A');
    expect(unitOf(fight, 'orc-grunt', 'A')).toBeDefined();
    Object.assign(shagrat, { health: 1 });
    const events = stepTo(fight, 20);
    expect(ofType(events, 'death').map((e) => [e.tick, e.unit])).toEqual([[8, shagrat.id]]);
    expect(feedsOf(events)).toEqual([]);
  });

  it('feeds nothing without the trait', () => {
    const { fight } = feeding([a('grima', 3, 1), a('haldir', 1, 1, ['blade'])]);
    expect(feedsOf(stepTo(fight, 40))).toEqual([]);
  });

  it.each([
    // [Sages, mana] at each breakpoint, 2 / 4 / 6.
    [['grima', 'galadriel'], 10],
    [['grima', 'galadriel', 'elrond', 'bilbo'], 20],
    [['grima', 'galadriel', 'elrond', 'bilbo', 'mouth-of-sauron', 'saruman'], 35],
  ] as const)('with %j, feeds %i mana', (sages, mana) => {
    const [first, ...rest] = sages;
    const allies = [a(first, 3, 1), ...rest.map((id, col) => a(id, col, 0)), a('haldir', 6, 1, ['blade'])];
    const { fight } = feeding(allies);
    const haldir = unitOf(fight, 'haldir', 'A');
    const feeds = feedsOf(stepTo(fight, 16));
    expect(feeds.map((e) => [e.tick, e.target, e.amount])).toEqual([[16, haldir.id, mana]]);
    expect(haldir.mana).toBe(mana);
  });
});

describe('feeding the carry: the mana (sim-spec 12.3)', () => {
  it('gives a unit casting none, with a `feed` event of 0', () => {
    // Haldir, at full mana and stunned until 10, casts Lórien volley on 10 (0.4 s, release 22).
    const { fight, grima } = feeding([...SAGES, a('haldir', 1, 1, ['blade'])], { free: { haldir: 10 } });
    const haldir = unitOf(fight, 'haldir', 'A');
    fill(haldir);
    const events = stepTo(fight, 16);
    expect(ofType(events, 'cast').filter((e) => e.unit === haldir.id).map((e) => e.tick)).toEqual([10]);
    expect(feedsOf(events)).toEqual([{ type: 'feed', tick: 16, unit: grima.id, target: haldir.id, amount: 0 }]);
    expect(haldir.mana).toBe(0);
  });

  it('gives none above max mana, the event giving what it gained', () => {
    // Haldir's max mana is 60. At 60: 0; at 55: 5.
    for (const [start, amount] of [
      [60, 0],
      [55, 5],
    ] as const) {
      const { fight } = feeding([...SAGES, a('haldir', 1, 1, ['blade'])]);
      const haldir = unitOf(fight, 'haldir', 'A');
      Object.assign(haldir, { mana: start });
      expect(feedsOf(stepTo(fight, 16)).map((e) => e.amount), `from ${start}`).toEqual([amount]);
      expect(haldir.mana).toBe(60);
    }
  });

  it('gives nothing for an interrupted cast', () => {
    const { fight, grima } = feeding([...SAGES, a('haldir', 1, 1, ['blade'])]);
    const events = stepTo(fight, 5);
    fight.applyStatus(unitOf(fight, 'gimli', 'B').id, grima.id, { kind: 'stun', seconds: 1 });
    events.push(...stepTo(fight, 30));
    expect(ofType(fight.events, 'interrupt')).toMatchObject([{ tick: 5, unit: grima.id, castTick: 1 }]);
    expect(feedsOf(events)).toEqual([]);
    expect(unitOf(fight, 'haldir', 'A').mana).toBe(0);
  });

  it('gives nothing when the Sage dies in its wind-up', () => {
    // Gríma on (3, 3), on 1 Health: Beregond on (3, 4) strikes her on 1, and the blow lands on 8.
    const { fight, grima } = feeding([a('grima', 3, 3), a('galadriel', 0, 0), a('haldir', 1, 1, ['blade'])], { B: [b('beregond', 3, 4)], free: { beregond: 1 } });
    Object.assign(grima, { health: 1 });
    const events = stepTo(fight, 30);
    expect(ofType(events, 'death').map((e) => [e.tick, e.unit])).toEqual([[8, grima.id]]);
    expect(feedsOf(events)).toEqual([]);
  });
});

describe('fedUnitOf (sim-spec 14)', () => {
  it('names the non-Sage unit with the most items, by its index, and none without the trait or a non-Sage unit', () => {
    const board = [...SAGES, a('balin', 5, 1, ['mail']), a('haldir', 1, 1, ['blade', 'bow'])];
    expect(fedUnitOf(board, [])).toBe(3);
    expect(fedUnitOf([a('grima', 3, 1), a('haldir', 1, 1, ['blade'])], [])).toBeNull();
    expect(fedUnitOf(SAGES, [])).toBeNull();
  });

  /**
   * Gríma and Elrond are the Sages; Gríma and Lurtz make Isengard active. Lurtz (cost 2 Archer, 450 ×
   * 1.15 = 517.5 → 518) and Balin (cost 2 Bruiser, 700 × 1.15 = 805) hold no items and are 1★: Balin
   * has the more max Health, unless the pits give Lurtz 20 × 15 = 300, 818.
   */
  const PITS_BOARD = [a('grima', 3, 1), a('elrond', 0, 0), a('lurtz', 1, 1), a('balin', 5, 1)];

  it('counts the breeding pits’ Health, as a fight starts the units with them', () => {
    expect(fedUnitOf(PITS_BOARD, [])).toBe(3);
    expect(fedUnitOf(PITS_BOARD, [], 20)).toBe(2);
  });

  it.each([
    [0, 'balin'],
    [20, 'lurtz'],
  ] as const)('names the unit a fight feeds at its first Sage cast, with %i stacks', (pits, fed) => {
    expect(PITS_BOARD[fedUnitOf(PITS_BOARD, [], pits)!]!.unitId).toBe(fed);
    const { fight, grima } = feeding(PITS_BOARD, { extra: { pits: { A: pits, B: 0 } } });
    expect(feedsOf(stepTo(fight, 16)).map((e) => [e.unit, e.target])).toEqual([[grima.id, unitOf(fight, fed, 'A').id]]);
  });
});
