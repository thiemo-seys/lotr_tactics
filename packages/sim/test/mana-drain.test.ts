// Roster slice B's mana drain and `highestManaEnemy`: Gríma's Wormtongue (docs/design.md section 5;
// docs/sim-spec.md sections 10.2, 10.3, 10.5 and 14, the `drain` event), and the `drainMana` and
// `highestManaEnemy` items of section 15's roster slice B tests.
//
// Written from the spec before the build: the new ids and the `drain` event are read through casts
// so that this file compiles before the data and the event types have them.
//
// Gríma (sim-spec 10.5, design 5): cost 1, Support (Health 500, Mana 40 / 80, Range 3), Isengard,
// Sorcerer and Sage. Wormtongue is `highestManaEnemy`: damage 0.8 D magic; drain 40 mana, with a
// 0.5 s wind-up (15 ticks) and a strike: cast on tick 1, it lands on 16 and she is ready on 19.
// 0.8 D at cost 1 is 160 magic at 1★, 240 at 2★, 360 at 3★ (sim-spec 10.2). Alone, no trait of hers
// is active, so her Ability Power is 100.
//
// Boards are given in board coordinates: `b` places a team B unit by its board hex (sim-spec 5).

import { describe, expect, it } from 'vitest';
import { Fight, simulateCombat, type PlacedUnit, type UnitState } from '../src/combat/combat.js';
import type { CombatEvent } from '../src/combat/events.js';
import type { ItemId } from '../src/data/items.js';
import type { UnitId } from '../src/data/units.js';
import { fromOffset, type Hex } from '../src/hex.js';
import type { Star, Team } from '../src/types.js';
import { castsOf, hashEvents, input, ofType, placed, stepTo } from './helpers.js';

const at = (col: number, row: number): Hex => fromOffset({ col, row });
const a = (unitId: string, col: number, row: number, items: readonly ItemId[] = [], star: Star = 1): PlacedUnit => placed(unitId as UnitId, col, row, star, items);
const b = (unitId: string, col: number, row: number, items: readonly ItemId[] = [], star: Star = 1): PlacedUnit => placed(unitId as UnitId, 6 - col, 7 - row, star, items);

/** A `drain` event (sim-spec 14): `target` lost `amount` mana to `source`'s `drainMana`. */
interface Drain {
  readonly type: 'drain';
  readonly tick: number;
  readonly source: number;
  readonly target: number;
  readonly amount: number;
}

const drainsOf = (events: readonly CombatEvent[]): Drain[] => events.filter((e) => (e as { readonly type: string }).type === 'drain') as unknown as Drain[];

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

/**
 * Gríma on (col, row), default (3, 1), with full mana against `B`, everyone else stunned until
 * `free[unitId]` or 400; `mana` sets enemies' mana by unit id.
 */
function wormtongue(
  B: readonly PlacedUnit[],
  options: { star?: Star; col?: number; row?: number; mana?: Readonly<Record<string, number>>; free?: Readonly<Record<string, number>> } = {},
) {
  const fight = new Fight(input([a('grima', options.col ?? 3, options.row ?? 1, [], options.star ?? 1)], B));
  const grima = unitOf(fight, 'grima', 'A');
  for (const unit of fight.state.units) {
    if (unit === grima) continue;
    stunUntil(fight, unit, options.free?.[unit.unitId] ?? 400);
    const mana = options.mana?.[unit.unitId];
    if (mana !== undefined) Object.assign(unit, { mana });
  }
  fill(grima);
  return { fight, grima };
}

/** The units Gríma's cast locked (its aim's units). */
const lockedBy = (events: readonly CombatEvent[], grima: UnitState) => castsOf(events).find((e) => e.unit === grima.id)!.aims[0]!.units.map((u) => u.unit);

describe('drainMana (sim-spec 10.3)', () => {
  it('lands the damage first, with the mana it gives, then takes 40, with a `drain` event after the damage', () => {
    // Gimli (cost 3 Bruiser, Magic Resist 40, Mana 10 / 80) on 50 mana: 160 × 100 / 140 = 114.29 →
    // 114, which gives him floor(114 × 6 / 100) = 6 mana (sim-spec 9.1): 56, then 16.
    const { fight, grima } = wormtongue([b('gimli', 3, 4)], { mana: { gimli: 50 } });
    const gimli = unitOf(fight, 'gimli', 'B');
    const events = stepTo(fight, 16);
    expect(castsOf(events)).toMatchObject([{ tick: 1, unit: grima.id, ability: 'Wormtongue', releaseTick: 16, readyTick: 19 }]);
    expect(abilityHits(events, grima)).toEqual([[16, gimli.id, 114]]);
    expect(drainsOf(events)).toEqual([{ type: 'drain', tick: 16, source: grima.id, target: gimli.id, amount: 40 }]);
    const tick16 = events.filter((e) => e.tick === 16).map((e) => e.type as string);
    expect(tick16.indexOf('damage')).toBeLessThan(tick16.indexOf('drain'));
    expect(gimli.mana).toBe(16);
  });

  it('doesn’t take mana below 0, and the event gives the mana actually lost', () => {
    // 30 + 6 = 36, all of it lost.
    const { fight, grima } = wormtongue([b('gimli', 3, 4)], { mana: { gimli: 30 } });
    const gimli = unitOf(fight, 'gimli', 'B');
    const events = stepTo(fight, 16);
    expect(drainsOf(events)).toEqual([{ type: 'drain', tick: 16, source: grima.id, target: gimli.id, amount: 36 }]);
    expect(gimli.mana).toBe(0);
  });

  it.each([
    // [star, damage, mana after the damage, mana after the drain]
    // 2★: 240 × 100 / 140 = 171.43 → 171, floor(10.26) = 10: 60, then 20.
    // 3★: 360 × 100 / 140 = 257.14 → 257, floor(15.42) = 15, the cap per hit: 65, then 25.
    [1, 114, 16],
    [2, 171, 20],
    [3, 257, 25],
  ] as const)('drains the same 40 at %i★ (sim-spec 10.2)', (star, damage, left) => {
    const { fight, grima } = wormtongue([b('gimli', 3, 4)], { star, mana: { gimli: 50 } });
    const gimli = unitOf(fight, 'gimli', 'B');
    const events = stepTo(fight, 16);
    expect(abilityHits(events, grima)).toEqual([[16, gimli.id, damage]]);
    expect(drainsOf(events).map((e) => e.amount)).toEqual([40]);
    expect(gimli.mana).toBe(left);
  });

  it('emits nothing for a unit at 0 mana: one casting, which gains none from the damage, and still gets its max mana back if interrupted', () => {
    // Gimli at full mana, stunned until 10, casts And my axe! on 10 (0.4 s, release 22), spending his
    // mana. Gríma's cast locked him on 1, the only enemy; her strike on 16 gives him no mana, as he is
    // casting (sim-spec 10.6, Busy and mana), and leaves him at 0, so nothing is drained. Stunned on 18,
    // in his wind-up, he is interrupted and his mana goes back to 80.
    const { fight, grima } = wormtongue([b('gimli', 3, 4)], { free: { gimli: 10 }, mana: { gimli: 80 } });
    const gimli = unitOf(fight, 'gimli', 'B');
    const events = stepTo(fight, 16);
    expect(castsOf(events).filter((e) => e.unit === gimli.id)).toMatchObject([{ tick: 10, releaseTick: 22 }]);
    expect(abilityHits(events, grima)).toEqual([[16, gimli.id, 114]]);
    expect(gimli.mana).toBe(0);
    expect(drainsOf(events)).toEqual([]);
    events.push(...stepTo(fight, 17));
    fight.applyStatus(grima.id, gimli.id, { kind: 'stun', seconds: 1 });
    events.push(...stepTo(fight, 18));
    expect(ofType(fight.events, 'interrupt')).toMatchObject([{ unit: gimli.id, castTick: 10 }]);
    expect(gimli.mana).toBe(80);
  });
});

describe('highestManaEnemy (sim-spec 10.3)', () => {
  it('picks the enemy with the most current mana, not the highest share of its max', () => {
    // Beregond on 60 of 90 (67%) against Grishnákh on 45 of 50 (90%).
    const { fight, grima } = wormtongue([b('grishnakh', 4, 4), b('beregond', 3, 6)], { mana: { beregond: 60, grishnakh: 45 } });
    const events = stepTo(fight, 1);
    expect(lockedBy(events, grima)).toEqual([unitOf(fight, 'beregond', 'B').id]);
  });

  it('breaks a tie of mana by distance from the caster', () => {
    // Gríma on (3, 1), axial (3, 1): Beregond on (3, 4), axial (1, 4), is 3 away, Gimli on (3, 6),
    // axial (0, 6), 5. Both on 50.
    const { fight, grima } = wormtongue([b('gimli', 3, 6), b('beregond', 3, 4)], { mana: { beregond: 50, gimli: 50 } });
    const events = stepTo(fight, 1);
    expect(lockedBy(events, grima)).toEqual([unitOf(fight, 'beregond', 'B').id]);
  });

  it('breaks a tie of mana and distance by the section 5 tie-break, in each side’s perspective', () => {
    // Gríma on (3, 0), axial (3, 0); Gimli on (3, 4), axial (1, 4), and Beregond on (5, 4), axial
    // (3, 4), are both 4 away, both on 50, in the same row: team A takes the lower column, Gimli.
    // Mirrored, Gríma on team B takes Gimli too; on the board he has the higher column, (3, 3) against
    // Beregond's (1, 3).
    const run = (grimaTeam: Team) => {
      const enemies = [placed('gimli', 3, 3), placed('beregond', 1, 3)];
      const fight = new Fight(grimaTeam === 'A' ? input([a('grima', 3, 0)], enemies) : input(enemies, [a('grima', 3, 0)]));
      const grima = unitOf(fight, 'grima', grimaTeam);
      for (const unit of fight.state.units) {
        if (unit === grima) continue;
        stunUntil(fight, unit, 400);
        Object.assign(unit, { mana: 50 });
      }
      fill(grima);
      const events = stepTo(fight, 1);
      return { fight, grima, events };
    };
    const asA = run('A');
    expect(unitOf(asA.fight, 'gimli', 'B').hex).toEqual(at(3, 4));
    expect(lockedBy(asA.events, asA.grima)).toEqual([unitOf(asA.fight, 'gimli', 'B').id]);
    const asB = run('B');
    expect(unitOf(asB.fight, 'gimli', 'A').hex).toEqual(at(3, 3));
    expect(lockedBy(asB.events, asB.grima)).toEqual([unitOf(asB.fight, 'gimli', 'A').id]);
  });

  it('counts a monster without an ability as 0 mana, and drains nothing from it', () => {
    // A goblin (no ability, Magic Resist 15) on (3, 4) is 4 from Gríma on (3, 0); Haldir on (3, 6),
    // axial (0, 6), is 6. On 0 mana Haldir ties with the goblin and loses on distance; on 1 he has the
    // most. The goblin takes 160 × 100 / 115 = 139.13 → 139.
    const goblin: PlacedUnit = { unitId: 'goblin', star: 1, col: 3, row: 3, items: [] };
    const zero = wormtongue([goblin, b('haldir', 3, 6)], { col: 3, row: 0, mana: { haldir: 0 } });
    const zeroEvents = stepTo(zero.fight, 16);
    const theGoblin = unitOf(zero.fight, 'goblin', 'B');
    expect(lockedBy(zeroEvents, zero.grima)).toEqual([theGoblin.id]);
    expect(abilityHits(zeroEvents, zero.grima)).toEqual([[16, theGoblin.id, 139]]);
    expect(drainsOf(zeroEvents)).toEqual([]);
    const one = wormtongue([goblin, b('haldir', 3, 6)], { col: 3, row: 0, mana: { haldir: 1 } });
    expect(lockedBy(stepTo(one.fight, 1), one.grima)).toEqual([unitOf(one.fight, 'haldir', 'B').id]);
  });

  it('never picks an untargetable enemy', () => {
    const { fight, grima } = wormtongue([b('beregond', 3, 4), b('gimli', 3, 6)], { mana: { beregond: 60, gimli: 30 } });
    const beregond = unitOf(fight, 'beregond', 'B');
    fight.applyStatus(beregond.id, beregond.id, { kind: 'untargetable', seconds: 2 });
    const events = stepTo(fight, 1);
    expect(lockedBy(events, grima)).toEqual([unitOf(fight, 'gimli', 'B').id]);
  });

  it('gives the same event log for the same input', () => {
    const fight = input([a('grima', 3, 1), a('gimli', 3, 3)], [b('legolas', 3, 7), b('gandalf', 2, 7), b('beregond', 3, 4)], 4);
    expect(hashEvents(simulateCombat(fight).events)).toBe(hashEvents(simulateCombat(fight).events));
  });
});
