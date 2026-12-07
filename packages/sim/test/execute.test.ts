// Slice A2's execute: Grishnákh's Sneak (docs/design.md sections 5 and 7, Control effects;
// docs/sim-spec.md sections 2, 9.1, 10.3, 10.5, 12.4 and 14), and the "Control effects,
// displacement and execute" tests of section 15 for it.
//
// Grishnákh on (3, 3) casts Sneak on tick 1 at the enemy with the lowest Health, next to him on
// (3, 4), so he stays put and the stab lands at the release, 1 + 11 = 12 (sim-spec 10.6). 1.2 D at
// cost 1 is 240 physical. A unit the stab leaves alive with Health × 100 < max Health × 15 dies at
// once: no `damage` event for it, a `death` with `executedBy` Grishnákh (sim-spec 10.3, `execute`).
//
// Boards are given in board coordinates: `b` places a team B unit by its board hex (sim-spec 5).

import { describe, expect, it } from 'vitest';
import { Fight, type PlacedUnit, type UnitState } from '../src/combat/combat.js';
import type { CombatEvent } from '../src/combat/events.js';
import type { ItemId } from '../src/data/items.js';
import type { UnitId } from '../src/data/units.js';
import type { Team } from '../src/types.js';
import { castsOf, deathsOf, input, ofType, placed, shrugEventsOf, stepTo } from './helpers.js';

/** A team B unit placed on board hex (col, row): its own (6 − col, 7 − row) (sim-spec 5). */
const b = (unitId: UnitId, col: number, row: number, items: readonly ItemId[] = []): PlacedUnit => placed(unitId, 6 - col, 7 - row, 1, items);

function unitOf(fight: Fight, unitId: UnitState['unitId'], team: Team): UnitState {
  return fight.state.units.find((u) => u.unitId === unitId && u.team === team)!;
}

/** Stuns a unit, from itself, so that it acts again on `tick` (its stun's expiry tick, sim-spec 12.1). */
function stunUntil(fight: Fight, unit: UnitState, tick: number): void {
  fight.applyStatus(unit.id, unit.id, { kind: 'stun', seconds: (tick - fight.tick) / 30 });
}

/** [tick, target, amount, absorbed] of the ability damage a unit dealt. */
function abilityHits(events: readonly CombatEvent[], source: UnitState): [number, number, number, number][] {
  return ofType(events, 'damage').flatMap((e) => (e.source === source.id && e.kind === 'ability' ? [[e.tick, e.target, e.amount, e.absorbed]] : []));
}

/**
 * Grishnákh, with `items`, against `victim` on (3, 4) on `health` Health, and Éomer far off on (3, 7)
 * (780 Health, so never the lowest), everyone but Grishnákh stunned. `prepare` runs on tick 0.
 */
function sneak(victim: PlacedUnit, health: number, options: { A?: readonly PlacedUnit[]; B?: readonly PlacedUnit[]; until?: number; prepare?: (fight: Fight, victim: UnitState) => void } = {}) {
  const fight = new Fight(input([placed('grishnakh', 3, 3, 1, options.A?.[0]?.items ?? []), ...(options.A?.slice(1) ?? [])], [victim, ...(options.B ?? [b('eomer', 3, 7)])]));
  const grishnakh = unitOf(fight, 'grishnakh', 'A');
  const target = fight.state.units.find((u) => u.team === 'B' && u.unitId === victim.unitId)!;
  for (const unit of fight.state.units) if (unit !== grishnakh) stunUntil(fight, unit, 400);
  Object.assign(target, { health });
  Object.assign(grishnakh, { mana: grishnakh.base.maxMana });
  options.prepare?.(fight, target);
  const events = stepTo(fight, options.until ?? 12);
  return { fight, grishnakh, target, events };
}

describe('execute (sim-spec 10.3)', () => {
  it('kills a unit the stab leaves below 15% of its max Health, with no `damage` event for the kill and a `death` naming Grishnákh', () => {
    // Haldir (450 Health, Armor 15): 240 × 100 / 115 = 208.70 → 209. From 276 that leaves 67, and
    // 67 × 100 = 6,700 < 450 × 15 = 6,750.
    const { fight, grishnakh, target, events } = sneak(b('haldir', 3, 4), 276);
    expect(castsOf(events)).toMatchObject([{ tick: 1, unit: grishnakh.id, ability: 'Sneak', releaseTick: 12, readyTick: 15 }]);
    expect(events.filter((e) => e.tick === 12 && (e.type === 'damage' || e.type === 'death'))).toEqual([
      { type: 'damage', tick: 12, source: grishnakh.id, target: target.id, amount: 209, absorbed: 0, damageType: 'physical', crit: false, kind: 'ability', savedBy: null, poison: false },
      { type: 'death', tick: 12, unit: target.id, executedBy: grishnakh.id },
    ]);
    expect([target.alive, target.health]).toEqual([false, 0]);
    expect(fight.isOver()).toBe(false);
  });

  it('leaves a unit at exactly 15% alive, and executes one a Health point below', () => {
    // Aragorn: 600 × 1.6 = 960 Health and Armor 30 + 20 = 50: 240 × 100 / 150 = 160. From 304 that
    // leaves 144, and 144 × 100 = 14,400 = 960 × 15: not below. From 303, 143: below.
    const at15 = sneak(b('aragorn', 3, 4), 304);
    expect(abilityHits(at15.events, at15.grishnakh)).toEqual([[12, at15.target.id, 160, 0]]);
    expect(deathsOf(at15.events)).toEqual([]);
    expect([at15.target.alive, at15.target.health]).toEqual([true, 144]);
    const below = sneak(b('aragorn', 3, 4), 303);
    expect(deathsOf(below.events)).toEqual([{ type: 'death', tick: 12, unit: below.target.id, executedBy: below.grishnakh.id }]);
  });

  it('kills past a shield, which takes the stab', () => {
    // A 1,000 shield absorbs all 209; Haldir keeps his 50 Health, 50 × 100 < 6,750.
    const { grishnakh, target, events } = sneak(b('haldir', 3, 4), 50, {
      prepare: (fight, haldir) => fight.addShield(haldir.id, haldir.id, 1000, 10),
    });
    expect(abilityHits(events, grishnakh)).toEqual([[12, target.id, 209, 209]]);
    expect(deathsOf(events)).toEqual([{ type: 'death', tick: 12, unit: target.id, executedBy: grishnakh.id }]);
    expect(target.alive).toBe(false);
  });

  it('does nothing to a unit the step missed', () => {
    // Haldir, on 10 Health, becomes untargetable on 5, in the wind-up: the stab misses him (sim-spec 10.6).
    const { target, events } = sneak(b('haldir', 3, 4), 10, {
      until: 20,
      prepare: (fight, haldir) => {
        stepTo(fight, 5);
        fight.applyStatus(haldir.id, haldir.id, { kind: 'untargetable', seconds: 1 });
      },
    });
    expect(ofType(events, 'damage')).toEqual([]);
    expect(deathsOf(events)).toEqual([]);
    expect([target.alive, target.health]).toEqual([true, 10]);
  });

  it('makes the kill Grishnákh’s: the tide of battle, Andúril and a new prey follow the death as for any kill', () => {
    // Team A: Khamûl and the Witch-king (Nazgûl, hunting Haldir, who holds the most items), Háma and
    // Gamling (Rohan). The on-death hooks in order (sim-spec 9.1): the tide of battle for Háma, then
    // Gamling (action-slot order), then Andúril's +15% Attack Damage for Grishnákh, then the new prey, Éomer.
    const { fight, grishnakh, target, events } = sneak(b('haldir', 3, 4, ['blade']), 276, {
      A: [placed('grishnakh', 3, 3, 1, ['anduril']), placed('khamul', 0, 0), placed('witch-king', 1, 0), placed('hama', 5, 0), placed('gamling', 6, 0)],
    });
    const [hama, gamling, eomer] = [unitOf(fight, 'hama', 'A'), unitOf(fight, 'gamling', 'A'), unitOf(fight, 'eomer', 'B')];
    expect(ofType(fight.events, 'prey').filter((e) => e.tick === 0)).toMatchObject([{ team: 'A', unit: target.id }]);
    const after = events.filter((e) => e.tick === 12 && e.type !== 'damage');
    expect(after).toMatchObject([
      { type: 'death', unit: target.id, executedBy: grishnakh.id },
      { type: 'status', source: target.id, target: hama.id, status: 'buff', stat: 'attackSpeedPct', expiresTick: null, trait: 'rohan' },
      { type: 'status', source: target.id, target: gamling.id, status: 'buff', stat: 'attackSpeedPct', expiresTick: null, trait: 'rohan' },
      { type: 'status', target: grishnakh.id, status: 'buff', stat: 'attackDamagePct', value: 15, expiresTick: null, trait: null },
      { type: 'prey', team: 'A', unit: eomer.id },
    ]);
    expect(after).toHaveLength(5);
  });

  it.each([
    // Treebeard (Large): 650 × 1.6 = 1,040 Health, Armor 60: 240 × 100 / 160 = 150; 305 − 150 = 155,
    // 15,500 < 15,600.
    ['a Large unit, Treebeard', b('treebeard', 3, 4), 305],
    // The Cave Troll (Large monster): 2,400 Health, Armor 40: 171.43 → 171; 530 − 171 = 359, 35,900 < 36,000.
    ['a monster, the Cave Troll', { unitId: 'cave-troll', star: 1, col: 3, row: 3, items: [] } satisfies PlacedUnit, 530],
  ] as const)('executes %s like any other', (_, victim, health) => {
    const { grishnakh, target, events } = sneak(victim, health);
    expect(abilityHits(events, grishnakh)).toHaveLength(1);
    expect(deathsOf(events)).toEqual([{ type: 'death', tick: 12, unit: target.id, executedBy: grishnakh.id }]);
  });

  it('executes a summon like any other', () => {
    // Team B's Gorbag and Shagrat make the Mordor trait active: one grunt (stage 2: 400 Health, Armor 20),
    // here on 259 Health, the lowest. Grishnákh dashes to it: 240 × 100 / 120 = 200, leaving 59, and
    // 5,900 < 6,000.
    const fight = new Fight(input([placed('grishnakh', 3, 3)], [b('gorbag', 2, 7), b('shagrat', 4, 7)]));
    const grishnakh = unitOf(fight, 'grishnakh', 'A');
    const grunt = unitOf(fight, 'orc-grunt', 'B');
    for (const unit of fight.state.units) if (unit !== grishnakh) stunUntil(fight, unit, 400);
    Object.assign(grunt, { health: 259 });
    Object.assign(grishnakh, { mana: grishnakh.base.maxMana });
    const events = stepTo(fight, 80);
    expect(castsOf(events)[0]!.aims[0]!.units).toMatchObject([{ unit: grunt.id }]);
    expect(abilityHits(events, grishnakh).map(([, target, amount]) => [target, amount])).toEqual([[grunt.id, 200]]);
    expect(deathsOf(events)).toMatchObject([{ unit: grunt.id, executedBy: grishnakh.id }]);
  });

  it('isn’t shrugged off: a Hobbit with a shrug left is executed, spending none', () => {
    // Merry and Pippin make the Hobbit trait active: 1 shrug each, and +100 Health. Merry: 575 + 100
    // = 675 Health, Armor 25: 240 × 100 / 125 = 192; 293 − 192 = 101, 10,100 < 675 × 15 = 10,125.
    const { grishnakh, target, events } = sneak(b('merry', 3, 4), 293, { B: [b('pippin', 3, 7)] });
    expect(deathsOf(events)).toEqual([{ type: 'death', tick: 12, unit: target.id, executedBy: grishnakh.id }]);
    expect(shrugEventsOf(events)).toEqual([]);
    expect(target.shrugs).toBe(1);
  });
});
