// Roster slice B's breeding pits, the Isengard trait (docs/design.md section 4, The breeding pits;
// docs/sim-spec.md sections 7.4, 9.1, 12.3 and 14, `CombatInput.pits`, `standingAmpPct` and the
// validation; docs/game-spec.md sections 5, `pitsStacks`, and 9.4, steps 1 and 4), the "breeding
// pits" item of sim-spec 15's roster slice B tests and game-spec 13's "The breeding pits".
//
// While a team's Isengard trait is active (2 / 4), each Isengard unit gets +15 max Health and +1%
// damage amp for each of its team's stacks (`PITS` in data/traits.ts). The game raises a player's
// stacks by 1 / 2 at the start of each of their own fights with the trait active, and they are never
// lost.
//
// Written from the spec before the build: the new ids, `pits`, `pitsStacks` and the new context
// field are read through casts so that this file compiles before the types have them.
//
// Boards are given in board coordinates: `b` places a team B unit by its board hex (sim-spec 5).

import { describe, expect, it, vi } from 'vitest';
import { createCombat, Fight, simulateCombat, type CombatInput, type PlacedUnit, type UnitState } from '../src/combat/combat.js';
import { finalDamage } from '../src/combat/damage.js';
import type { CombatEvent } from '../src/combat/events.js';
import { ampSourceOf } from '../src/combat/fighters.js';
import { standingAmpPct } from '../src/combat/modifiers.js';
import { GIFTS, type GiftId } from '../src/data/gifts.js';
import type { ItemId } from '../src/data/items.js';
import type { OriginId } from '../src/data/traits.js';
import * as traitData from '../src/data/traits.js';
import type { UnitId } from '../src/data/units.js';
import { createGame, type FightReport, type Game } from '../src/game/game.js';
import type { Star, Team } from '../src/types.js';
import { field, nextPlanning, playerOf, skipTo } from './fixtures.js';
import { hashEvents, input, ofType, placed, stepTo } from './helpers.js';

const a = (unitId: string, col: number, row: number, items: readonly ItemId[] = [], star: Star = 1): PlacedUnit => placed(unitId as UnitId, col, row, star, items);
const b = (unitId: string, col: number, row: number, items: readonly ItemId[] = [], star: Star = 1): PlacedUnit => placed(unitId as UnitId, 6 - col, 7 - row, star, items);

/** A fight's input with each team's stacks (sim-spec 14, `CombatInput.pits`). */
const withPits = (fight: CombatInput, pits: { A: number; B: number }): CombatInput => ({ ...fight, pits }) as CombatInput;

function unitOf(fight: Fight, unitId: string, team: Team): UnitState {
  return fight.state.units.find((u) => u.unitId === unitId && u.team === team)!;
}

function stunUntil(fight: Fight, unit: UnitState, tick: number): void {
  fight.applyStatus(unit.id, unit.id, { kind: 'stun', seconds: (tick - fight.tick) / 30 });
}

function fill(unit: UnitState): void {
  Object.assign(unit, { mana: unit.base.maxMana });
}

function abilityHits(events: readonly CombatEvent[], source: UnitState): [number, number, number][] {
  return ofType(events, 'damage').flatMap((e) => (e.source === source.id && e.kind === 'ability' ? [[e.tick, e.target, e.amount]] : []));
}

/** The standing amp, with the context's `pits` (sim-spec 14). */
const standing = (origin: string, items: readonly ItemId[], traits: Record<string, number>, pits: number): number =>
  standingAmpPct(ampSourceOf(origin as OriginId, items, null), { traits, giftAmpPct: 0, oneRingCorruption: 0, pits } as unknown as Parameters<typeof standingAmpPct>[1]);

describe('the breeding pits’ numbers (design 4)', () => {
  it('gives +15 Health and +1% damage a stack, and the trait 1 / 2 stacks at 2 / 4', () => {
    expect((traitData as unknown as { PITS: unknown }).PITS).toMatchObject({ healthPerStack: 15, ampPctPerStack: 1 });
    const isengard = (traitData.TRAITS as unknown as Record<string, { breakpoints: readonly number[]; levels: readonly Record<string, number>[] }>)['isengard']!;
    expect(isengard.breakpoints).toEqual([2, 4]);
    expect(isengard.levels.map((level) => level['pitsStacks'])).toEqual([1, 2]);
  });
});

describe('the breeding pits in a fight (sim-spec 12.3)', () => {
  /**
   * Lurtz (cost 2 Archer: 450 × 1.15 = 517.5 → 518 Health) on (3, 1) and Sharku (cost 2 Fighter:
   * 600 × 1.15 = 690) on (0, 0) make Isengard active. Lurtz casts Piercing arrow on 1 at Gimli on (3, 4)
   * (Armor 40): 1.0 D at cost 2 is 250, 250 × 100 / 140 = 178.57 → 179 without stacks; with 10 stacks,
   * +150 Health each and a 10% amp, 275 × 100 / 140 = 196.43 → 196.
   */
  function piercingArrow(A: readonly PlacedUnit[], pits?: { A: number; B: number }) {
    const plain = input(A, [b('gimli', 3, 4)]);
    const fight = new Fight(pits === undefined ? plain : withPits(plain, pits));
    const lurtz = unitOf(fight, 'lurtz', 'A');
    for (const unit of fight.state.units) if (unit !== lurtz) stunUntil(fight, unit, 400);
    fill(lurtz);
    return { fight, lurtz, gimli: unitOf(fight, 'gimli', 'B') };
  }
  const ISENGARD = [a('lurtz', 3, 1), a('sharku', 0, 0)];

  it('gives each Isengard unit +15 max Health a stack while the trait is active, and it starts at full Health', () => {
    const { fight, lurtz } = piercingArrow(ISENGARD, { A: 10, B: 0 });
    const sharku = unitOf(fight, 'sharku', 'A');
    expect([lurtz.stats.maxHealth, lurtz.health]).toEqual([668, 668]);
    expect([sharku.stats.maxHealth, sharku.health]).toEqual([840, 840]);
  });

  it('gives them +1% damage a stack, on all their damage', () => {
    const { fight, lurtz, gimli } = piercingArrow(ISENGARD, { A: 10, B: 0 });
    const hits = abilityHits(stepTo(fight, 40), lurtz);
    expect(hits.map(([, target, amount]) => [target, amount])).toEqual([[gimli.id, 196]]);
  });

  it('gives a non-Isengard ally nothing', () => {
    // Gimli on team A beside them: Bruiser cost 3, 700 × 1.3 = 910.
    const fight = new Fight(withPits(input([...ISENGARD, a('gimli', 5, 1)], [b('haldir', 3, 7)]), { A: 10, B: 0 }));
    expect(unitOf(fight, 'gimli', 'A').stats.maxHealth).toBe(910);
  });

  it('does nothing with the trait inactive, whatever the stacks: the same fight as with none', () => {
    const lone = piercingArrow([a('lurtz', 3, 1)], { A: 10, B: 0 });
    expect(lone.lurtz.stats.maxHealth).toBe(518);
    expect(abilityHits(stepTo(lone.fight, 40), lone.lurtz).map(([, , amount]) => amount)).toEqual([179]);
    const fights = [undefined, { A: 10, B: 10 }].map((pits) => {
      const plain = input([a('lurtz', 3, 1), a('gimli', 3, 3)], [b('sharku', 3, 4), b('legolas', 3, 7)], 3);
      return simulateCombat(pits === undefined ? plain : withPits(plain, pits));
    });
    expect(hashEvents(fights[1]!.events)).toBe(hashEvents(fights[0]!.events));
  });

  it('takes 0 stacks when `pits` is left out', () => {
    const { fight, lurtz } = piercingArrow(ISENGARD);
    expect(lurtz.stats.maxHealth).toBe(518);
    expect(abilityHits(stepTo(fight, 40), lurtz).map(([, , amount]) => amount)).toEqual([179]);
  });

  it('gives each team its own stacks', () => {
    // Lurtz and Sharku on both teams, 0 stacks for A and 4 for B: 518 and 518 + 60 = 578.
    const fight = new Fight(withPits(input(ISENGARD, ISENGARD), { A: 0, B: 4 }));
    expect([unitOf(fight, 'lurtz', 'A').stats.maxHealth, unitOf(fight, 'lurtz', 'B').stats.maxHealth]).toEqual([518, 578]);
  });

  it.each([
    ['negative', { A: -1, B: 0 }],
    ['fractional', { A: 0, B: 1.5 }],
    ['not a number', { A: Number.NaN, B: 0 }],
  ])('throws on a %s count', (_, pits) => {
    expect(() => createCombat(withPits(input(ISENGARD, [b('gimli', 3, 4)]), pits))).toThrow();
  });

  it('accepts whole counts of 0 and more', () => {
    expect(() => createCombat(withPits(input(ISENGARD, [b('gimli', 3, 4)]), { A: 0, B: 25 }))).not.toThrow();
  });
});

describe('standingAmpPct with the pits (sim-spec 14)', () => {
  it('gives an Isengard source the pits’ amp while the trait is active, and nothing otherwise', () => {
    expect(standing('isengard', [], { isengard: 0 }, 10)).toBe(10);
    expect(standing('isengard', [], { isengard: 1 }, 7)).toBe(7);
    expect(standing('isengard', [], {}, 10)).toBe(0);
    expect(standing('mordor', [], { isengard: 0 }, 10)).toBe(0);
  });

  it('matches the amp a fight gives', () => {
    // The Piercing arrow above, with 10 stacks: the standing amp worked into the pipeline (sim-spec 9.1).
    const fight = new Fight(withPits(input([a('lurtz', 3, 1), a('sharku', 0, 0)], [b('gimli', 3, 4)]), { A: 10, B: 0 }));
    const [lurtz, gimli] = [unitOf(fight, 'lurtz', 'A'), unitOf(fight, 'gimli', 'B')];
    for (const unit of fight.state.units) if (unit !== lurtz) stunUntil(fight, unit, 400);
    fill(lurtz);
    const amp = standing('isengard', [], { isengard: 0 }, 10);
    const expected = finalDamage(250, 'physical', gimli.stats, { ampPct: amp, overtimePct: 100, reductionPct: 0 });
    expect(abilityHits(stepTo(fight, 40), lurtz).map(([, , amount]) => amount)).toEqual([expected]);
  });
});

// The game layer (game-spec 5 and 9.4).

const stacksOf = (game: Game, seat: number): number => (game.state.players[seat] as unknown as { readonly pitsStacks: number }).pitsStacks;

function setStacks(game: Game, seat: number, stacks: number): void {
  Object.assign(playerOf(game, seat), { pitsStacks: stacks });
}

/** A fight's `pits`, 0 for a team left out (sim-spec 14). */
const pitsOf = (report: FightReport) => {
  const pits = (report.input as { readonly pits?: { readonly A: number; readonly B: number } }).pits;
  return { A: pits?.A ?? 0, B: pits?.B ?? 0 };
};

/** A game at the planning of round stage-round, with every player's bench, board, items and Gifts cleared. */
function gameAt(seed: number, players: number, stage: number, round: number): Game {
  const game = createGame({ seed, players });
  skipTo(game, stage, round);
  for (let seat = 0; seat < players; seat++) playerOf(game, seat).returnEverything();
  return game;
}

/** Puts units on a player's front row, from column 0. */
function board(game: Game, seat: number, units: readonly string[]): void {
  units.forEach((unitId, col) => field(game, seat, unitId as UnitId, { col, row: 3 }));
}

/** The Isengard crest, found by its trait (design 9: Pits of Isengard becomes it). */
const ISENGARD_CREST = (Object.keys(GIFTS) as GiftId[]).find((id) => (GIFTS[id].combat as { crest?: string } | undefined)?.crest === 'isengard')!;

describe('the breeding pits in the game (game-spec 9.4)', () => {
  it('start at 0 for every player, in their public view', () => {
    const game = createGame({ seed: 1, players: 8 });
    expect(game.state.players.map((_, seat) => stacksOf(game, seat))).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('has an Isengard crest', () => {
    expect(ISENGARD_CREST).toBeDefined();
  });

  it.each([
    [['lurtz'], false, 0],
    [['lurtz', 'sharku'], false, 1],
    [['lurtz'], true, 1],
    [['lurtz', 'sharku', 'ugluk', 'grima'], false, 2],
  ] as const)('rise at the start of a PvP fight with %j (crest: %s): +%i, before the fight, which has them', (isengard, crest, gain) => {
    const game = gameAt(41, 2, 2, 1);
    // Room on the board for all of them.
    playerOf(game, 0).level = Math.max(playerOf(game, 0).level, isengard.length);
    board(game, 0, isengard);
    board(game, 1, ['legolas']);
    if (crest) playerOf(game, 0).gifts.push(ISENGARD_CREST);
    expect(stacksOf(game, 0)).toBe(0);
    const report = game.fight();
    expect([stacksOf(game, 0), stacksOf(game, 1)]).toEqual([gain, 0]);
    const [fight] = report.fights;
    const stacks = [gain, 0];
    expect(pitsOf(fight!)).toEqual({ A: stacks[fight!.home], B: stacks[fight!.away!] });
  });

  it('rise in PvE rounds too, the monsters’ team getting none', () => {
    const game = gameAt(42, 2, 1, 2);
    board(game, 0, ['lurtz', 'sharku']);
    const report = game.fight();
    expect(stacksOf(game, 0)).toBe(1);
    const fight = report.fights.find((f) => f.home === 0)!;
    expect(fight.kind).toBe('pve');
    expect(pitsOf(fight)).toEqual({ A: 1, B: 0 });
  });

  it('rise once a round for each player, never for a ghost of their board, which fights with its owner’s', () => {
    const game = gameAt(43, 3, 2, 1);
    for (const seat of [0, 1, 2]) board(game, seat, ['lurtz', 'sharku']);
    [5, 7, 9].forEach((stacks, seat) => setStacks(game, seat, stacks));
    const report = game.fight();
    const after = [6, 8, 10];
    expect([0, 1, 2].map((seat) => stacksOf(game, seat))).toEqual(after);
    expect(report.fights.map((f) => f.kind).sort()).toEqual(['ghost', 'pvp']);
    for (const fight of report.fights) expect(pitsOf(fight), fight.kind).toEqual({ A: after[fight.home], B: after[fight.away!] });
  });

  it('don’t rise in a Council round', () => {
    const game = gameAt(44, 2, 2, 3);
    board(game, 0, ['lurtz', 'sharku']);
    // A full board, so a unit from the Council isn't moved onto it before the fights.
    playerOf(game, 0).level = 2;
    game.fight();
    expect(stacksOf(game, 0)).toBe(1);
    nextPlanning(game);
    expect([game.state.stage, game.state.round, game.state.phase]).toEqual([2, 5, 'planning']);
    expect(stacksOf(game, 0)).toBe(1);
    game.fight();
    expect(stacksOf(game, 0)).toBe(2);
  });

  it('are kept while the trait is inactive, and passed to the fight all the same', () => {
    const game = gameAt(45, 2, 2, 1);
    board(game, 0, ['lurtz']);
    board(game, 1, ['legolas']);
    setStacks(game, 0, 3);
    const report = game.fight();
    game.advance();
    expect(stacksOf(game, 0)).toBe(3);
    const fight = report.fights[0]!;
    expect(pitsOf(fight)[fight.home === 0 ? 'A' : 'B']).toBe(3);
  });

  it('draw nothing: raising them takes nothing from the game’s generator', () => {
    // Seat 0's Isengard is active, so the game raises its stacks from 0 to 1 at the start of the fight.
    // Against a run where that raise is stubbed to set the stacks directly, without the game, the
    // fights, the next round's shops and the next round's seeds are the same.
    const play = (stubbed: boolean) => {
      const game = gameAt(46, 2, 2, 1);
      board(game, 0, ['lurtz', 'ugluk']);
      board(game, 1, ['legolas', 'aragorn']);
      const proto = Object.getPrototypeOf(game) as { heatForges: (living: readonly unknown[]) => void };
      const heat = stubbed ? vi.spyOn(proto, 'heatForges').mockImplementation(() => setStacks(game, 0, 1)) : undefined;
      try {
        const first = game.fight();
        expect(stacksOf(game, 0)).toBe(1);
        game.advance();
        const shops = game.state.players.map((player) => [...player.shop]);
        const next = game.fight();
        return { results: first.fights.map((f) => hashEvents(f.result.events)), shops, seeds: next.fights.map((f) => f.input.seed) };
      } finally {
        heat?.mockRestore();
      }
    };
    expect(play(false)).toEqual(play(true));
  });
});
