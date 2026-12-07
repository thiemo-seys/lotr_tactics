// Roster slice C's Grace: Arwen's Evenstar (docs/design.md sections 5 and 7, Healing, and section 12,
// items 6 and 7; docs/sim-spec.md sections 2, 9.1, 9.2, 10.3, 10.5, 12.1, 12.6 and 14), and the Grace
// items of section 15's roster slice C tests.
//
// Arwen (cost 3 Fighter: 600 × 1.3 = 780 Health, Armor and Magic Resist 30 + 10 = 40, mana 0 / 60)
// casts Evenstar with a 0.5 s wind-up: cast on tick 1, release on 1 + 15 = 16, ready on 19 (sim-spec
// 10.6). Grace lasts 5 s, to 16 + 150 = 166, and holds 1.0 H at cost 3: 200 × 1.5 = 300 at 1★ with
// 100 Ability Power (sim-spec 10.2).
//
// The damage that saves is mostly Beregond's Shield bash (cost 1 Tank): 1.0 D = 200 physical, cast on
// the tick his stun ends, released 12 ticks later; on Haldir (cost 1 Archer: 450 Health, Armor 15)
// 200 × 100 / 115 = 173.91 → 174, on Arwen 200 × 100 / 140 = 142.86 → 143 (sim-spec 9.1).
//
// Written from the spec before the build: the new ids, the `grace` status and `damage`'s `savedBy` are
// read through casts so that this file compiles before the data and the types have them.
//
// Boards are given in board coordinates: `b` places a team B unit by its board hex (sim-spec 5). Axial
// coordinates in comments are (q, r), with q = col − (row − (row & 1)) / 2.

import { describe, expect, it } from 'vitest';
import { Fight, type PlacedUnit, type StatusEffect, type UnitState } from '../src/combat/combat.js';
import type { CombatEvent } from '../src/combat/events.js';
import type { ItemId } from '../src/data/items.js';
import type { UnitId } from '../src/data/units.js';
import { fromOffset } from '../src/hex.js';
import type { Star, Team } from '../src/types.js';
import { castsOf, deathsOf, input, ofType, placed, shrugEventsOf, statusesOf, stepTo } from './helpers.js';

const a = (unitId: string, col: number, row: number, items: readonly ItemId[] = [], star: Star = 1): PlacedUnit => placed(unitId as UnitId, col, row, star, items);
const b = (unitId: string, col: number, row: number, items: readonly ItemId[] = [], star: Star = 1): PlacedUnit => placed(unitId as UnitId, 6 - col, 7 - row, star, items);
/** The One Ring's bearer, at Corruption `ring` (sim-spec 12.6). */
const bearing = (unit: PlacedUnit, ring: number): PlacedUnit => ({ ...unit, ring });

const other = (team: Team): Team => (team === 'A' ? 'B' : 'A');

function unitOf(fight: Fight, unitId: string, team: Team): UnitState {
  return fight.state.units.find((u) => u.unitId === unitId && u.team === team)!;
}

/** The unit of `team` standing on board hex (col, row). */
function on(fight: Fight, team: Team, col: number, row: number): UnitState {
  const hex = fromOffset({ col, row });
  return fight.state.units.find((u) => u.team === team && u.hex.q === hex.q && u.hex.r === hex.r)!;
}

/** Stuns a unit, from itself, so that it acts again on `tick` (its stun's expiry tick, sim-spec 12.1). */
function stunUntil(fight: Fight, unit: UnitState, tick: number): void {
  fight.applyStatus(unit.id, unit.id, { kind: 'stun', seconds: (tick - fight.tick) / 30 });
}

function fill(unit: UnitState): void {
  Object.assign(unit, { mana: unit.base.maxMana });
}

function setHealth(unit: UnitState, health: number): void {
  Object.assign(unit, { health });
}

/** Sets a unit's Health to `pct`% of its max Health. */
function healthPct(unit: UnitState, pct: number): void {
  setHealth(unit, Math.round((unit.stats.maxHealth * pct) / 100));
}

/** A `damage` event with `savedBy` (sim-spec 14, with roster slice C). */
type Damage = Extract<CombatEvent, { type: 'damage' }> & { readonly savedBy: number | null };
const damagesOf = (events: readonly CombatEvent[]): Damage[] => ofType(events, 'damage') as Damage[];
const gracesOf = (events: readonly CombatEvent[]) => statusesOf(events, 'grace');

/** The `damage` event sim-spec 14 gives, with `savedBy` the Grace's source or null. */
function hit(tick: number, source: UnitState, target: UnitState, amount: number, savedBy: UnitState | null, more: { absorbed?: number; damageType?: string; kind?: string } = {}) {
  const { absorbed = 0, damageType = 'physical', kind = 'ability' } = more;
  return { type: 'damage', tick, source: source.id, target: target.id, amount, absorbed, damageType, crit: false, kind, savedBy: savedBy?.id ?? null, poison: false };
}

function healed(tick: number, source: UnitState, target: UnitState, amount: number) {
  return { type: 'heal', tick, source: source.id, target: target.id, amount, gift: null };
}

/** A `status` event of `grace` (sim-spec 14, with roster slice C): its heal as `value`. */
function grace(tick: number, source: UnitState, target: UnitState, value: number, expiresTick: number) {
  return { type: 'status', tick, source: source.id, target: target.id, status: 'grace', stat: null, value, expiresTick, trait: null };
}

/** The damage, heal and death events on `tick`, in order. */
function outcomeOn(events: readonly CombatEvent[], tick: number): CombatEvent[] {
  return events.filter((e) => e.tick === tick && (e.type === 'damage' || e.type === 'heal' || e.type === 'death'));
}

interface Staged {
  readonly fight: Fight;
  readonly arwen: UnitState;
  /** The unit that deals the damage, if any. */
  readonly hitter: UnitState | undefined;
  /** The events from tick 1 to the release, 16. */
  readonly events: CombatEvent[];
}

/**
 * Arwen, on `arwenTeam`, with full mana, casts Evenstar on tick 1, releasing on 16. `hitter`, the unit
 * of that id on the other team, is stunned until `hitAt` (if after tick 1), with full mana unless
 * `hitterCasts` is false, so it casts then. Every other unit is stunned until 400, and so is Arwen from
 * her release unless `keepArwen`, so nothing else happens. `prepare` runs on tick 0, after the stuns.
 */
function evenstar(
  A: readonly PlacedUnit[],
  B: readonly PlacedUnit[],
  options: { arwenTeam?: Team; hitter?: string; hitAt?: number; hitterCasts?: boolean; keepArwen?: boolean; prepare?: (fight: Fight) => void } = {},
): Staged {
  const { arwenTeam = 'A', hitAt = 20, hitterCasts = true } = options;
  const fight = new Fight(input(A, B));
  const arwen = unitOf(fight, 'arwen', arwenTeam);
  const hitter = options.hitter === undefined ? undefined : unitOf(fight, options.hitter, other(arwenTeam));
  for (const unit of fight.state.units) if (unit !== arwen && unit !== hitter) stunUntil(fight, unit, 400);
  if (hitter !== undefined) {
    if (hitAt > 1) stunUntil(fight, hitter, hitAt);
    if (hitterCasts) fill(hitter);
  }
  fill(arwen);
  options.prepare?.(fight);
  const events = stepTo(fight, 16);
  if (options.keepArwen !== true) stunUntil(fight, arwen, 400);
  return { fight, arwen, hitter, events };
}

describe('Evenstar gives Grace (sim-spec 10.3, 10.5, 12.1 and 14)', () => {
  it('gives it to Arwen herself with everyone at full Health: a `status` of `grace` at the release, with its heal and expiry', () => {
    // Arwen on (3, 2), axial (2, 2); Gimli on (3, 3), axial (2, 3), 1 away. Both at 100%: a tie to the
    // nearer, Arwen, at 0 (sim-spec 10.3). The step is on an ally, so a strike (sim-spec 10.6 and 14).
    const { arwen, events } = evenstar([a('arwen', 3, 2), a('gimli', 3, 3)], [b('beregond', 3, 7)]);
    expect(castsOf(events)).toMatchObject([{ tick: 1, unit: arwen.id, ability: 'Evenstar', releaseTick: 16, readyTick: 19 }]);
    expect(castsOf(events)[0]!.aims).toEqual([
      { step: 0, select: 'lowestHealthPctAllyWithin', side: 'ally', delivery: 'strike', units: [{ unit: arwen.id, landTick: 16 }], hexes: [], hits: 1, hitGap: 0, centre: null },
    ]);
    expect(gracesOf(events)).toEqual([grace(16, arwen, arwen, 300, 166)]);
  });

  it.each([
    // 1.0 H × cost factor 1.5 × star factor × Ability Power / 100 (sim-spec 10.2).
    [1, [], 300],
    [2, [], 450],
    [3, [], 675],
    // A Staff: +15 Ability Power, 300 × 115 / 100 = 345.
    [1, ['staff'], 345],
    // 2★ with a Staff: 450 × 115 / 100 = 517.5, held unrounded until it heals (sim-spec 12.1).
    [2, ['staff'], 517.5],
  ] as const)('holds 1.0 H at Arwen’s star level and Ability Power: %i★ with %j, %i', (star, items, heal) => {
    const { arwen, events } = evenstar([a('arwen', 3, 2, items, star)], [b('beregond', 3, 7)]);
    expect(gracesOf(events)).toEqual([grace(16, arwen, arwen, heal, 166)]);
  });
});

describe('Evenstar’s ally: `lowestHealthPctAllyWithin(2)` with `self` (sim-spec 10.3)', () => {
  it('picks the lowest Health % within 2 hexes of Arwen, leaving out a lower one 3 away', () => {
    // Arwen (3, 2), axial (2, 2), at 100%; Gimli (3, 3), axial (2, 3), 1 away, at 60%; Haldir (1, 2),
    // axial (0, 2), 2 away, at 40%; Faramir (0, 2), axial (−1, 2), 3 away, at 10%.
    const { fight, arwen, events } = evenstar([a('arwen', 3, 2), a('gimli', 3, 3), a('haldir', 1, 2), a('faramir', 0, 2)], [b('beregond', 3, 7)], {
      prepare: (f) => {
        healthPct(unitOf(f, 'gimli', 'A'), 60);
        healthPct(unitOf(f, 'haldir', 'A'), 40);
        healthPct(unitOf(f, 'faramir', 'A'), 10);
      },
    });
    expect(gracesOf(events)).toEqual([grace(16, arwen, unitOf(fight, 'haldir', 'A'), 300, 166)]);
  });

  it.each([
    // Gimli (1 away) and Haldir (2 away) both at exactly 50%: the nearer, Gimli.
    ['Gimli, the nearer of two at 50%', 100, 'gimli'],
    // With Arwen at 50% too, she is the nearest, at 0.
    ['Arwen herself, at 0, with all three at 50%', 50, 'arwen'],
  ] as const)('breaks a tie to the nearer: %s', (_, arwenPct, picked) => {
    const { fight, arwen, events } = evenstar([a('arwen', 3, 2), a('gimli', 3, 3), a('haldir', 1, 2)], [b('beregond', 3, 7)], {
      prepare: (f) => {
        healthPct(unitOf(f, 'arwen', 'A'), arwenPct);
        healthPct(unitOf(f, 'gimli', 'A'), 50);
        healthPct(unitOf(f, 'haldir', 'A'), 50);
      },
    });
    expect(gracesOf(events)).toEqual([grace(16, arwen, unitOf(fight, picked, 'A'), 300, 166)]);
  });

  it.each([
    // Team A: Arwen on (3, 2), axial (2, 2); two Haldirs on (2, 2) and (4, 2), axial (1, 2) and (3, 2),
    // both 1 away on 100 Health. The section 5 tie-break in team A's perspective: same row, the lower
    // column, (2, 2).
    ['A', [a('arwen', 3, 2), a('haldir', 2, 2), a('haldir', 4, 2)], [b('beregond', 3, 7)], [2, 2]],
    // Team B, mirrored: Arwen on board (3, 5), Haldirs on board (2, 5) and (4, 5), own (4, 2) and
    // (2, 2): the lower own column is board (4, 5).
    ['B', [a('beregond', 3, 0)], [b('arwen', 3, 5), b('haldir', 2, 5), b('haldir', 4, 5)], [4, 5]],
  ] as const)('then by the section 5 tie-break in Arwen’s team’s perspective: team %s', (team, A, B, [col, row]) => {
    const { fight, arwen, events } = evenstar(A, B, {
      arwenTeam: team,
      prepare: (f) => {
        for (const unit of f.state.units) if (unit.unitId === 'haldir') setHealth(unit, 100);
      },
    });
    expect(gracesOf(events)).toEqual([grace(16, arwen, on(fight, team, col, row), 300, 166)]);
  });

  it('misses an ally that dies before the release, and gives no one else Grace', () => {
    // Haldir (3, 3) on 10 Health is the lowest, locked on tick 1. Beregond (board (3, 4), axial (1, 4)),
    // next to him and 2 from Arwen, casts on tick 1 too and releases on 13: 174 kills Haldir.
    const { fight, arwen, events } = evenstar([a('arwen', 3, 2), a('haldir', 3, 3)], [b('beregond', 3, 4)], {
      hitter: 'beregond',
      hitAt: 1,
      prepare: (f) => setHealth(unitOf(f, 'haldir', 'A'), 10),
    });
    const haldir = unitOf(fight, 'haldir', 'A');
    const evenstarCast = castsOf(events).find((c) => c.unit === arwen.id)!;
    expect(evenstarCast.aims[0]!.units).toEqual([{ unit: haldir.id, landTick: 16 }]);
    expect(deathsOf(events)).toEqual([{ type: 'death', tick: 13, unit: haldir.id, executedBy: null }]);
    expect(gracesOf(events)).toEqual([]);
  });

  it('feeds the carry as a Sage’s cast does', () => {
    // Arwen and Gríma are Sages: Sage 2, 10 mana to the non-Sage ally holding the most items, Haldir
    // with a Blade, at the release, with a `feed` event (sim-spec 12.3, Feeding the carry).
    const { fight, arwen, events } = evenstar([a('arwen', 3, 2), a('grima', 0, 0), a('haldir', 6, 0, ['blade'])], [b('beregond', 3, 7)]);
    const haldir = unitOf(fight, 'haldir', 'A');
    expect(ofType(events, 'feed')).toEqual([{ type: 'feed', tick: 16, unit: arwen.id, target: haldir.id, amount: 10 }]);
    expect(haldir.mana).toBe(10);
  });
});

/**
 * Arwen on (3, 2) graces Haldir on (3, 3), 1 away, on `health` Health (he has the lowest Health %).
 * Beregond on board (3, 4), axial (1, 4), next to Haldir and 2 from Arwen, so Haldir is his target,
 * casts on `hitAt` (20 by default) and releases 12 ticks later.
 */
function graceOnHaldir(
  health: number,
  options: { haldirItems?: readonly ItemId[]; beregondItems?: readonly ItemId[]; arwenStar?: Star; arwenItems?: readonly ItemId[]; haldirStar?: Star; hitAt?: number; prepare?: (fight: Fight) => void } = {},
) {
  const staged = evenstar([a('arwen', 3, 2, options.arwenItems ?? [], options.arwenStar ?? 1), a('haldir', 3, 3, options.haldirItems ?? [], options.haldirStar ?? 1)], [b('beregond', 3, 4, options.beregondItems ?? [])], {
    hitter: 'beregond',
    hitAt: options.hitAt ?? 20,
    prepare: (fight) => {
      setHealth(unitOf(fight, 'haldir', 'A'), health);
      options.prepare?.(fight);
    },
  });
  return { ...staged, haldir: unitOf(staged.fight, 'haldir', 'A'), beregond: staged.hitter! };
}

describe('the save (sim-spec 9.1, Grace)', () => {
  it('takes the unit to 1 Health with a `damage` event naming Arwen in `savedBy`, then heals the Grace’s heal from Arwen', () => {
    // Haldir on 50 takes 174 on 32: saved, taking 50 − 1 = 49; then 300 from Arwen, to 301. His mana
    // goes by the 49 he took: floor(49 × 6 / 100) = 2, not floor(174 × 6 / 100) = 10.
    const { fight, arwen, haldir, beregond, events } = graceOnHaldir(50);
    expect(gracesOf(events)).toEqual([grace(16, arwen, haldir, 300, 166)]);
    events.push(...stepTo(fight, 32));
    expect(castsOf(events).filter((c) => c.unit === beregond.id)).toMatchObject([{ tick: 20, releaseTick: 32 }]);
    expect(outcomeOn(events, 32)).toEqual([hit(32, beregond, haldir, 49, arwen), healed(32, arwen, haldir, 300)]);
    expect(deathsOf(events)).toEqual([]);
    expect([haldir.alive, haldir.health, haldir.mana]).toEqual([true, 301, 2]);
  });

  it('comes after the shields: the `damage` counts what they absorbed and the Health down to 1', () => {
    // A 100 shield absorbs 100 of the 174, and the 74 left would take Haldir's 50 below 0: saved, the
    // event's amount 100 + 49 = 149 with 100 absorbed. Mana: floor(149 × 6 / 100) = 8.
    const { fight, arwen, haldir, beregond, events } = graceOnHaldir(50, { prepare: (f) => f.addShield(unitOf(f, 'haldir', 'A').id, unitOf(f, 'haldir', 'A').id, 100, 10) });
    events.push(...stepTo(fight, 32));
    expect(outcomeOn(events, 32)).toEqual([hit(32, beregond, haldir, 149, arwen, { absorbed: 100 }), healed(32, arwen, haldir, 300)]);
    expect([haldir.alive, haldir.health, haldir.statuses.shield, haldir.mana]).toEqual([true, 301, 0, 8]);
  });

  it('saves from damage that would leave exactly 0', () => {
    // 174 on 174 Health: saved, taking 173.
    const { fight, arwen, haldir, beregond, events } = graceOnHaldir(174);
    events.push(...stepTo(fight, 32));
    expect(outcomeOn(events, 32)).toEqual([hit(32, beregond, haldir, 173, arwen), healed(32, arwen, haldir, 300)]);
    expect(haldir.health).toBe(301);
  });

  it('isn’t spent by damage that isn’t fatal, and saves a unit on 1 Health, which takes none', () => {
    // 174 on 175 leaves 1: no save. Beregond, given full mana again, casts on his ready tick, 35, and
    // releases on 47: on 1 Health Haldir is saved, taking 1 − 1 = 0, and healed to 301.
    const { fight, arwen, haldir, beregond, events } = graceOnHaldir(175);
    events.push(...stepTo(fight, 32));
    expect(outcomeOn(events, 32)).toEqual([hit(32, beregond, haldir, 174, null)]);
    expect(haldir.health).toBe(1);
    fill(beregond);
    events.push(...stepTo(fight, 47));
    expect(outcomeOn(events, 47)).toEqual([hit(47, beregond, haldir, 0, arwen), healed(47, arwen, haldir, 300)]);
    expect([haldir.alive, haldir.health]).toEqual([true, 301]);
  });

  it('saves once: the next fatal damage kills', () => {
    // Saved on 32, Haldir is set to 10 Health; Beregond's second bash, released on 47, kills him.
    const { fight, haldir, beregond, events } = graceOnHaldir(50);
    events.push(...stepTo(fight, 32));
    setHealth(haldir, 10);
    fill(beregond);
    events.push(...stepTo(fight, 47));
    expect(damagesOf(events).filter((e) => e.tick === 47)).toEqual([hit(47, beregond, haldir, 174, null)]);
    expect(deathsOf(events)).toEqual([{ type: 'death', tick: 47, unit: haldir.id, executedBy: null }]);
    expect(ofType(events, 'heal').filter((e) => e.tick === 47)).toEqual([]);
  });

  it('saves nothing once it has ended at its expiry, 166, which emits nothing', () => {
    // Beregond casts on 170 and releases on 182.
    const { fight, haldir, beregond, events } = graceOnHaldir(50, { hitAt: 170 });
    events.push(...stepTo(fight, 182));
    expect(events.filter((e) => e.tick === 166)).toEqual([]);
    expect(damagesOf(events)).toEqual([hit(182, beregond, haldir, 174, null)]);
    expect(deathsOf(events)).toEqual([{ type: 'death', tick: 182, unit: haldir.id, executedBy: null }]);
  });

  it('heals no higher than max Health', () => {
    // A 2★ Arwen's Grace holds 450 (sim-spec 10.2). Saved at 1, Haldir heals 449, to his max, 450.
    const { fight, arwen, haldir, beregond, events } = graceOnHaldir(50, { arwenStar: 2 });
    expect(gracesOf(events)).toEqual([grace(16, arwen, haldir, 450, 166)]);
    events.push(...stepTo(fight, 32));
    expect(outcomeOn(events, 32)).toEqual([hit(32, beregond, haldir, 49, arwen), healed(32, arwen, haldir, 449)]);
    expect(haldir.health).toBe(450);
  });

  it('rounds the heal only as it heals: a Grace holding 517.5 heals 518', () => {
    // A 2★ Arwen with a Staff holds 517.5 (sim-spec 10.2 and 12.1). A 3★ Haldir, max Health 1,012, has
    // room for it: saved at 1, he heals Math.round(517.5) = 518, to 519.
    const { fight, arwen, haldir, beregond, events } = graceOnHaldir(50, { arwenStar: 2, arwenItems: ['staff'], haldirStar: 3 });
    expect(gracesOf(events)).toEqual([grace(16, arwen, haldir, 517.5, 166)]);
    events.push(...stepTo(fight, 32));
    expect(outcomeOn(events, 32)).toEqual([hit(32, beregond, haldir, 49, arwen), healed(32, arwen, haldir, 518)]);
    expect(haldir.health).toBe(519);
  });

  it('heals in overtime cut as of the save, while the Grace keeps its 5 s', () => {
    // Everyone stunned on tick 0, in normal time, so not shortened (sim-spec 6.1): Arwen to 940 with full
    // mana, so she casts on 940 and releases on 955: Grace of 300, before overtime (sim-spec 10.3), to
    // 955 + 150 = 1105, not shortened (12.1). Beregond casts on 960 and releases on 972, n =
    // floor(72 / 30) = 2: 200 × 1.2 = 240 physical, 240 × 100 / 140 = 171.43 → 171 on Arwen's 50
    // Health: saved, 49. The heal is cut by 20%: 300 × 0.8 = 240, to 241.
    const fight = new Fight(input([a('arwen', 3, 2)], [b('beregond', 3, 4)]));
    const [arwen, beregond] = [unitOf(fight, 'arwen', 'A'), unitOf(fight, 'beregond', 'B')];
    stunUntil(fight, arwen, 940);
    stunUntil(fight, beregond, 960);
    fill(arwen);
    fill(beregond);
    setHealth(arwen, 50);
    const events = stepTo(fight, 955);
    expect(castsOf(events)).toMatchObject([{ tick: 940, unit: arwen.id, releaseTick: 955 }]);
    expect(gracesOf(events)).toEqual([grace(955, arwen, arwen, 300, 1105)]);
    stunUntil(fight, arwen, 1300);
    events.push(...stepTo(fight, 972));
    expect(outcomeOn(events, 972)).toEqual([hit(972, beregond, arwen, 49, arwen), healed(972, arwen, arwen, 240)]);
    expect(arwen.health).toBe(241);
  });

  it('heals from Arwen though she has died since', () => {
    // Arwen on (2, 3), axial (1, 3), graces Haldir on (3, 3), axial (2, 3), on 10 Health. She is then set
    // to 10 Health. Gimli on board (3, 4), axial (1, 4), next to both, casts And my axe! on 20 and
    // releases on 32: 0.9 D at cost 3 = 270 physical to the adjacent enemies in action-slot order, Arwen
    // (row 3, column 2) first: she dies. Then Haldir: 270 × 100 / 115 = 234.78 → 235 on 10, saved,
    // taking 9, and healed 300 by Arwen. Gimli's kill buff comes from Arwen's death alone (sim-spec 10.3).
    const { fight, arwen, hitter: gimli, events } = evenstar([a('arwen', 2, 3), a('haldir', 3, 3)], [b('gimli', 3, 4)], {
      hitter: 'gimli',
      prepare: (f) => setHealth(unitOf(f, 'haldir', 'A'), 10),
    });
    const haldir = unitOf(fight, 'haldir', 'A');
    expect(gracesOf(events)).toEqual([grace(16, arwen, haldir, 300, 166)]);
    setHealth(arwen, 10);
    events.push(...stepTo(fight, 32));
    const on32 = outcomeOn(events, 32);
    expect(on32.map((e) => e.type)).toEqual(['damage', 'death', 'damage', 'heal']);
    expect(on32[0]).toMatchObject({ target: arwen.id, savedBy: null });
    expect(on32[1]).toEqual({ type: 'death', tick: 32, unit: arwen.id, executedBy: null });
    expect(on32.slice(2)).toEqual([hit(32, gimli!, haldir, 9, arwen), healed(32, arwen, haldir, 300)]);
    expect([haldir.alive, haldir.health]).toEqual([true, 301]);
    expect(statusesOf(events, 'buff').filter((e) => e.target === gimli!.id && e.stat === 'attackDamagePct')).toHaveLength(1);
  });

  it('heals Gollum by the damage taken, not the damage that would have killed', () => {
    // Gollum (cost 3) on board (3, 4), next to Haldir, on 100 Health, casts My precious on 20: 3 bites
    // of 0.4 D at cost 3 = 120 physical, on 32, 35 and 38, each 120 × 100 / 115 = 104.35 → 104 on
    // Haldir, Gollum healing 50% of each (sim-spec 10.3, `healFromDamage`). The first, on Haldir's 31,
    // is a save: 30 taken, so Gollum heals 15, not 52. Haldir, healed to 301, takes the next two in
    // full, and Gollum heals 52 from each.
    const { fight, arwen, hitter: gollum, events } = evenstar([a('arwen', 3, 2), a('haldir', 3, 3)], [b('gollum', 3, 4)], {
      hitter: 'gollum',
      prepare: (f) => {
        setHealth(unitOf(f, 'haldir', 'A'), 31);
        setHealth(unitOf(f, 'gollum', 'B'), 100);
      },
    });
    const haldir = unitOf(fight, 'haldir', 'A');
    events.push(...stepTo(fight, 38));
    expect(damagesOf(events).map((e) => [e.tick, e.amount, e.savedBy])).toEqual([
      [32, 30, arwen.id],
      [35, 104, null],
      [38, 104, null],
    ]);
    expect(ofType(events, 'heal').filter((e) => e.source === gollum!.id).map((e) => [e.tick, e.amount])).toEqual([
      [32, 15],
      [35, 52],
      [38, 52],
    ]);
    expect(haldir.health).toBe(301 - 104 - 104);
  });

  it('heals a Glamdring holder by the damage taken', () => {
    // Beregond holds Glamdring: +15 Ability Power, so his bash is 200 × 115 / 100 = 230 physical, 230 ×
    // 100 / 115 = 200 on Haldir's 51: saved, taking 50. Glamdring heals 20% of it, 10, not 40, after
    // the Grace's heal (sim-spec 9.1). Beregond is on 100 Health.
    const { fight, arwen, haldir, beregond, events } = graceOnHaldir(51, { beregondItems: ['glamdring'], prepare: (f) => setHealth(unitOf(f, 'beregond', 'B'), 100) });
    events.push(...stepTo(fight, 32));
    expect(outcomeOn(events, 32)).toEqual([hit(32, beregond, haldir, 50, arwen), healed(32, arwen, haldir, 300), healed(32, beregond, beregond, 10)]);
    expect(beregond.health).toBe(110);
  });

  it('lets Orcrist and Herugrim check the Health after the heal', () => {
    // Haldir with Orcrist (+20 Armor) and Herugrim (+150 Health): 600 max Health, Armor 35. The bash: 200 ×
    // 100 / 135 = 148.15 → 148 on 50, saved at 1 and healed to 301, not below 50% (300): neither
    // triggers, so no untargetable, buff or shield for him.
    const { fight, arwen, haldir, beregond, events } = graceOnHaldir(50, { haldirItems: ['orcrist', 'herugrim'] });
    expect(haldir.stats.maxHealth).toBe(600);
    events.push(...stepTo(fight, 40));
    expect(outcomeOn(events, 32)).toEqual([hit(32, beregond, haldir, 49, arwen), healed(32, arwen, haldir, 300)]);
    expect(ofType(events, 'shield').filter((e) => e.target === haldir.id)).toEqual([]);
    expect(ofType(events, 'status').filter((e) => e.target === haldir.id && e.tick >= 32 && e.status !== 'stun')).toEqual([]);
  });

  it('is no death: no tide of battle, Andúril or new prey; the next fatal damage is, with all three', () => {
    // Team B: Beregond with Andúril; Háma and Éowyn (Rohan 2: the tide of battle); the Ringwraith and
    // Khamûl (Nazgûl 2), whose prey is Haldir, holding a Blade, the most items. All far off and
    // stunned. Haldir is saved on 32; set to 10 Health, he dies to the second bash, on 47.
    const fight = new Fight(
      input(
        [a('arwen', 3, 2), a('haldir', 3, 3, ['blade'])],
        [b('beregond', 3, 4, ['anduril']), b('khamul', 6, 7), b('ringwraith', 5, 7), b('eowyn', 1, 7), b('hama', 0, 7)],
      ),
    );
    const [arwen, haldir, beregond] = [unitOf(fight, 'arwen', 'A'), unitOf(fight, 'haldir', 'A'), unitOf(fight, 'beregond', 'B')];
    for (const unit of fight.state.units) if (unit !== arwen && unit !== beregond) stunUntil(fight, unit, 400);
    stunUntil(fight, beregond, 20);
    fill(beregond);
    fill(arwen);
    setHealth(haldir, 50);
    expect(ofType(fight.events, 'prey')).toMatchObject([{ tick: 0, team: 'B', unit: haldir.id }]);
    const events = stepTo(fight, 16);
    stunUntil(fight, arwen, 400);
    events.push(...stepTo(fight, 32));
    expect(outcomeOn(events, 32)).toEqual([hit(32, beregond, haldir, 49, arwen), healed(32, arwen, haldir, 300)]);
    const afterSave = events.filter((e) => e.tick === 32 && (e.type === 'death' || e.type === 'prey' || (e.type === 'status' && e.status !== 'stun')));
    expect(afterSave).toEqual([]);

    setHealth(haldir, 10);
    fill(beregond);
    events.push(...stepTo(fight, 47));
    const afterDeath = events.filter((e) => e.tick === 47 && (e.type === 'death' || e.type === 'prey' || (e.type === 'status' && e.status !== 'stun')));
    const [eowyn, hama] = [unitOf(fight, 'eowyn', 'B'), unitOf(fight, 'hama', 'B')];
    expect(afterDeath).toMatchObject([
      { type: 'death', unit: haldir.id, executedBy: null },
      { type: 'status', target: eowyn.id, status: 'buff', stat: 'attackSpeedPct', expiresTick: null, trait: 'rohan' },
      { type: 'status', target: hama.id, status: 'buff', stat: 'attackSpeedPct', expiresTick: null, trait: 'rohan' },
      { type: 'status', target: beregond.id, status: 'buff', stat: 'attackDamagePct', value: 15, expiresTick: null, trait: null },
      { type: 'prey', team: 'B', unit: arwen.id },
    ]);
    expect(afterDeath).toHaveLength(5);
  });

  it('saves from a basic attack', () => {
    // Arwen alone on (3, 3), axial (2, 3), graces herself; on 20 Health. Beregond on board (3, 4), next
    // to her, with no mana to cast, attacks from 20: his blow saves her, taking 19, crit or not.
    const { fight, arwen, hitter: beregond, events } = evenstar([a('arwen', 3, 3)], [b('beregond', 3, 4)], {
      hitter: 'beregond',
      hitterCasts: false,
      prepare: (f) => setHealth(unitOf(f, 'arwen', 'A'), 20),
    });
    events.push(...stepTo(fight, 60));
    const first = damagesOf(events)[0]!;
    expect(first).toMatchObject({ source: beregond!.id, target: arwen.id, amount: 19, absorbed: 0, kind: 'attack', savedBy: arwen.id });
    expect(events[events.indexOf(first) + 1]).toEqual(healed(first.tick, arwen, arwen, 300));
    expect(arwen.alive).toBe(true);
  });

  it('saves from trait damage: a Rider’s flank charge', () => {
    // Sharku and Gamling (Rider 2: 100 bonus physical damage) on board (3, 5) and (4, 5), axial (1, 5)
    // and (2, 5), each 3 from Arwen on (3, 2), axial (2, 2), stunned until 60, when they charge her
    // (sim-spec 12.3). 100 × 100 / 140 = 71.43 → 71: the first, on her 10 Health, is a save, taking 9;
    // the second, on 301, isn't.
    const fight = new Fight(input([a('arwen', 3, 2)], [b('sharku', 3, 5), b('gamling', 4, 5)]));
    const arwen = unitOf(fight, 'arwen', 'A');
    for (const unit of fight.state.units) if (unit !== arwen) stunUntil(fight, unit, 60);
    fill(arwen);
    setHealth(arwen, 10);
    const events = stepTo(fight, 16);
    stunUntil(fight, arwen, 400);
    events.push(...stepTo(fight, 80));
    const charges = damagesOf(events).filter((e) => e.kind === 'trait');
    expect(charges).toHaveLength(2);
    expect(charges[0]).toMatchObject({ target: arwen.id, amount: 9, kind: 'trait', savedBy: arwen.id });
    expect(events[events.indexOf(charges[0]!) + 1]).toEqual(healed(charges[0]!.tick, arwen, arwen, 300));
    expect(charges[1]).toMatchObject({ target: arwen.id, amount: 71, savedBy: null });
    expect(arwen.alive).toBe(true);
  });

  it('saves from item damage: an Oakenshield’s, on 1 Health, taking none', () => {
    // Arwen alone on (3, 3), on 1 Health, graces herself and then attacks Beregond, next to her, who
    // holds an Oakenshield: 30% of her blow's damage comes back as magic item damage (sim-spec 12.4).
    // On 1 Health she is saved, taking 0.
    const { fight, arwen, events } = evenstar([a('arwen', 3, 3)], [b('beregond', 3, 4, ['oakenshield'])], {
      keepArwen: true,
      prepare: (f) => setHealth(unitOf(f, 'arwen', 'A'), 1),
    });
    events.push(...stepTo(fight, 60));
    const back = damagesOf(events).filter((e) => e.target === arwen.id);
    expect(back[0]).toMatchObject({ amount: 0, absorbed: 0, damageType: 'magic', kind: 'item', savedBy: arwen.id });
    expect(events[events.indexOf(back[0]!) + 1]).toEqual(healed(back[0]!.tick, arwen, arwen, 300));
    expect(arwen.alive).toBe(true);
  });
});

describe('an execute and Grace (sim-spec 10.3, `execute`)', () => {
  /**
   * Grishnákh (team A) on (3, 3), axial (2, 3), stunned until 20 with full mana, casts Sneak on 20 and
   * strikes on 20 + 11 = 31, already next to the victim on board (3, 4), axial (1, 4), the enemy with the
   * lowest Health: 1.2 D at cost 1 = 240 physical. Arwen (team B) on board (3, 5), axial (1, 5), next to
   * the victim, graces it on 16.
   */
  function sneak(victim: PlacedUnit, health: number) {
    const fight = new Fight(input([a('grishnakh', 3, 3)], [victim, b('arwen', 3, 5)]));
    const [grishnakh, arwen, target] = [unitOf(fight, 'grishnakh', 'A'), unitOf(fight, 'arwen', 'B'), on(fight, 'B', 3, 4)];
    for (const unit of fight.state.units) if (unit !== grishnakh && unit !== arwen) stunUntil(fight, unit, 400);
    stunUntil(fight, grishnakh, 20);
    fill(grishnakh);
    fill(arwen);
    setHealth(target, health);
    const events = stepTo(fight, 16);
    expect(gracesOf(events)).toEqual([grace(16, arwen, target, 300, 166)]);
    stunUntil(fight, arwen, 400);
    events.push(...stepTo(fight, 31));
    return { fight, grishnakh, arwen, target, events };
  }

  it('kills a unit with Grace the stab leaves alive below 15%, with no save and no heal', () => {
    // Haldir on 276 takes 240 × 100 / 115 = 208.70 → 209: 67 left, 67 × 100 < 450 × 15 = 6,750.
    const { grishnakh, target, events } = sneak(b('haldir', 3, 4), 276);
    expect(outcomeOn(events, 31)).toEqual([hit(31, grishnakh, target, 209, null), { type: 'death', tick: 31, unit: target.id, executedBy: grishnakh.id }]);
    expect(target.alive).toBe(false);
  });

  it('is a save when the stab would kill, and the execute then finds the unit at 1 Health plus the heal: above 15% it lives', () => {
    // Haldir on 100: saved, taking 99, healed to 301; 301 × 100 = 30,100 ≥ 6,750, so not executed.
    const { arwen, grishnakh, target, events } = sneak(b('haldir', 3, 4), 100);
    expect(outcomeOn(events, 31)).toEqual([hit(31, grishnakh, target, 99, arwen), healed(31, arwen, target, 300)]);
    expect([target.alive, target.health]).toEqual([true, 301]);
  });

  it('… and below 15% it is executed after the save', () => {
    // A 3★ Gimli: 700 × 1.3 × 3.24 = 2,948.4 → 2,948 Health, Armor 40. On 100 he takes 240 × 100 / 140 =
    // 171.43 → 171: saved, taking 99, healed to 301; 301 × 100 = 30,100 < 2,948 × 15 = 44,220: executed.
    const { arwen, grishnakh, target, events } = sneak(b('gimli', 3, 4, [], 3), 100);
    expect(target.stats.maxHealth).toBe(2948);
    expect(outcomeOn(events, 31)).toEqual([
      hit(31, grishnakh, target, 99, arwen),
      healed(31, arwen, target, 300),
      { type: 'death', tick: 31, unit: target.id, executedBy: grishnakh.id },
    ]);
    expect(target.alive).toBe(false);
  });
});

describe('a new Grace (sim-spec 12.1; design 12, item 7)', () => {
  it('replaces the one in place, with its own heal, expiry and `status` event, whatever their sizes', () => {
    // A 3★ Arwen on (2, 2), axial (1, 2), 2 from Haldir on (3, 3), axial (2, 3), graces him on 16: 675
    // (1.0 × 200 × 1.5 × 2.25), to 166. A 1★ Arwen on (4, 2), axial (3, 2), 1 from him, stunned until 20
    // with full mana, graces him on 35: 300, to 185. Beregond on board (3, 4) casts on 170 and releases on
    // 182, after the first Grace's expiry and before the second's: the 1★ Arwen's saves him, healing 300.
    const fight = new Fight(input([a('arwen', 2, 2, [], 3), a('arwen', 4, 2), a('haldir', 3, 3)], [b('beregond', 3, 4)]));
    const [elder, younger, haldir, beregond] = [on(fight, 'A', 2, 2), on(fight, 'A', 4, 2), unitOf(fight, 'haldir', 'A'), unitOf(fight, 'beregond', 'B')];
    for (const unit of fight.state.units) if (unit !== elder && unit !== younger && unit !== beregond) stunUntil(fight, unit, 400);
    stunUntil(fight, younger, 20);
    stunUntil(fight, beregond, 170);
    for (const unit of [elder, younger, beregond]) fill(unit);
    setHealth(haldir, 50);
    const events = stepTo(fight, 16);
    stunUntil(fight, elder, 400);
    events.push(...stepTo(fight, 35));
    stunUntil(fight, younger, 400);
    expect(gracesOf(events)).toEqual([grace(16, elder, haldir, 675, 166), grace(35, younger, haldir, 300, 185)]);
    events.push(...stepTo(fight, 182));
    expect(outcomeOn(events, 182)).toEqual([hit(182, beregond, haldir, 49, younger), healed(182, younger, haldir, 300)]);
    expect([haldir.alive, haldir.health]).toEqual([true, 301]);
  });
});

describe('nothing stops Grace: it isn’t a control effect (sim-spec 12.1)', () => {
  it.each([
    // Sam, a Hobbit with a shrug (Sam and Pippin: Hobbit 2), keeps it.
    ['a Hobbit with a shrug left', [a('arwen', 3, 2), a('sam', 3, 3), a('pippin', 0, 0)], 'sam', undefined],
    ['a stun-immune unit', [a('arwen', 3, 2), a('haldir', 3, 3)], 'haldir', { kind: 'stunImmune', seconds: 10 }],
    ['a Large unit', [a('arwen', 3, 2), a('treebeard', 3, 3)], 'treebeard', undefined],
  ] as const)('lands on %s', (_, A, id, status) => {
    const { fight, arwen, events } = evenstar(A, [b('beregond', 3, 7)], {
      prepare: (f) => {
        const unit = unitOf(f, id, 'A');
        healthPct(unit, 50);
        if (status !== undefined) f.applyStatus(unit.id, unit.id, status as StatusEffect);
      },
    });
    const unit = unitOf(fight, id, 'A');
    expect(gracesOf(events)).toEqual([grace(16, arwen, unit, 300, 166)]);
    expect(shrugEventsOf(events)).toEqual([]);
    if (id === 'sam') expect(unit.shrugs).toBe(1);
  });
});

describe('Grace on the One Ring’s bearer at Grip (sim-spec 12.6; design 12, item 6)', () => {
  it('takes hold on the bearer and saves it, but another unit’s Grace heals nothing and emits no `heal`', () => {
    // Haldir bears the Ring at Corruption 7: Grip, and Burden of 4 × 5% = 20%, so 450 − 90 = 360 max
    // Health; invisible until 90. On 50 Health he is the lowest. Beregond casts on 100 and releases on
    // 112: 174 on 50, saved at 1, and Arwen's heal does nothing.
    const { fight, arwen, events } = evenstar([a('arwen', 3, 2), bearing(a('haldir', 3, 3), 7)], [b('beregond', 3, 4)], {
      hitter: 'beregond',
      hitAt: 100,
      prepare: (f) => setHealth(unitOf(f, 'haldir', 'A'), 50),
    });
    const [haldir, beregond] = [unitOf(fight, 'haldir', 'A'), unitOf(fight, 'beregond', 'B')];
    expect(haldir.stats.maxHealth).toBe(360);
    expect(gracesOf(events)).toEqual([grace(16, arwen, haldir, 300, 166)]);
    events.push(...stepTo(fight, 112));
    expect(outcomeOn(events, 112)).toEqual([hit(112, beregond, haldir, 49, arwen)]);
    expect(ofType(events, 'heal').filter((e) => e.target === haldir.id)).toEqual([]);
    expect([haldir.alive, haldir.health]).toEqual([true, 1]);
  });

  it('heals the bearer when it gave itself the Grace: Arwen as the bearer', () => {
    // Arwen alone bears the Ring at Corruption 7: 780 − 156 = 624 max Health. On 50 she graces herself;
    // Beregond's 143 on 112 is a save, and her own heal of 300 lands, to 301.
    const { fight, arwen, hitter: beregond, events } = evenstar([bearing(a('arwen', 3, 3), 7)], [b('beregond', 3, 4)], {
      hitter: 'beregond',
      hitAt: 100,
      prepare: (f) => setHealth(unitOf(f, 'arwen', 'A'), 50),
    });
    expect(arwen.stats.maxHealth).toBe(624);
    expect(gracesOf(events)).toEqual([grace(16, arwen, arwen, 300, 166)]);
    events.push(...stepTo(fight, 112));
    expect(outcomeOn(events, 112)).toEqual([hit(112, beregond!, arwen, 49, arwen), healed(112, arwen, arwen, 300)]);
    expect(arwen.health).toBe(301);
  });
});
