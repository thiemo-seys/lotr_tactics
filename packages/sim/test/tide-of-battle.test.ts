// The tide of battle, the Rohan trait (docs/design.md section 4, docs/sim-spec.md sections 9.1 and
// 12.3): every non-summon death, on either team, monsters included, gives every living Rohan unit on
// each team with the trait a fight-long Attack Speed stack (+5% / +12%), team A's first, each in
// action-slot order; summons dying give nothing.
//
// Boards are in board coordinates: `b` places a team B unit by its board hex (sim-spec 5).

import { describe, expect, it } from 'vitest';
import { Fight, simulateCombat, type PlacedUnit, type UnitState } from '../src/combat/combat.js';
import type { CombatEvent } from '../src/combat/events.js';
import type { ItemId } from '../src/data/items.js';
import type { FighterId, MonsterId } from '../src/data/monsters.js';
import type { UnitId } from '../src/data/units.js';
import type { Team } from '../src/types.js';
import { hashEvents, input, ofType, placed, stepTo } from './helpers.js';

const b = (unitId: UnitId, col: number, row: number, items: readonly ItemId[] = []): PlacedUnit => placed(unitId, 6 - col, 7 - row, 1, items);
const monsterB = (unitId: MonsterId, col: number, row: number): PlacedUnit => ({ unitId, star: 1, col: 6 - col, row: 7 - row, items: [] });

function unitOf(fight: Fight, unitId: FighterId | 'orc-grunt', team: Team): UnitState {
  return fight.state.units.find((u) => u.unitId === unitId && u.team === team)!;
}

function stunUntil(fight: Fight, unit: UnitState, tick: number): void {
  fight.applyStatus(unit.id, unit.id, { kind: 'stun', seconds: (tick - fight.tick) / 30 });
}

/** The tide of battle's stacks, as [tick, target, value]. */
const rohanStacks = (events: readonly CombatEvent[]) =>
  ofType(events, 'status')
    .filter((e) => (e as { trait?: string | null }).trait === 'rohan')
    .map((e) => [e.tick, e.target, e.value]);

/**
 * Stuns everyone but `killer` until tick 100, sets `victim` to 1 Health, and steps to tick 8, when the
 * blow `killer` swings on tick 1 lands (sim-spec 9).
 */
function killOnTick8(fight: Fight, killer: UnitState, victim: UnitState): CombatEvent[] {
  for (const unit of fight.state.units) if (unit !== killer) stunUntil(fight, unit, 100);
  Object.assign(victim, { health: 1 });
  const events = stepTo(fight, 8);
  expect(ofType(events, 'death')).toEqual([{ type: 'death', tick: 8, unit: victim.id, executedBy: null }]);
  return events;
}

describe('the tide of battle', () => {
  it('gives every living Rohan unit +5% Attack Speed for the rest of the fight when an enemy falls, right after its death', () => {
    // Legolas, not a Guardian, keeps Sam from the Guardian trait's shield.
    const fight = new Fight(input([placed('hama', 3, 3), placed('gamling', 0, 0)], [b('sam', 3, 4), b('legolas', 0, 7)]));
    const [hama, gamling, sam] = [unitOf(fight, 'hama', 'A'), unitOf(fight, 'gamling', 'A'), unitOf(fight, 'sam', 'B')];
    const events = killOnTick8(fight, hama, sam);
    const death = events.findIndex((e) => e.type === 'death');
    // Slots: Háma (row 3) 0, Gamling (row 0) 1.
    expect(events.slice(death + 1, death + 3)).toEqual([
      expect.objectContaining({ type: 'status', tick: 8, target: hama.id, status: 'buff', stat: 'attackSpeedPct', value: 5, expiresTick: null, trait: 'rohan' }),
      expect.objectContaining({ type: 'status', tick: 8, target: gamling.id, status: 'buff', stat: 'attackSpeedPct', value: 5, expiresTick: null, trait: 'rohan' }),
    ]);
    expect(hama.stats.attackSpeed).toBeCloseTo(0.6 * 1.05, 10);
    expect(gamling.stats.attackSpeed).toBeCloseTo(0.7 * 1.05, 10);
  });

  it('gives it when an ally falls, to the living Rohan units only', () => {
    // Háma, Gamling and Éomer: three Rohan units, the first level. Gimli kills Háma.
    const fight = new Fight(input([placed('hama', 3, 3), placed('gamling', 0, 0), placed('eomer', 1, 0)], [b('gimli', 3, 4)]));
    const [hama, gamling, eomer, gimli] = [unitOf(fight, 'hama', 'A'), unitOf(fight, 'gamling', 'A'), unitOf(fight, 'eomer', 'A'), unitOf(fight, 'gimli', 'B')];
    expect(rohanStacks(killOnTick8(fight, gimli, hama))).toEqual([
      [8, gamling.id, 5],
      [8, eomer.id, 5],
    ]);
  });

  it('gives it to both teams’ Rohan units, team A’s first', () => {
    // Éomer (B) kills Sam (A), the only Guardian on his team. A's slots: Sam 0, Gamling 1, Théoden 2;
    // B's: Éomer 0, Éowyn 1.
    const fight = new Fight(input([placed('sam', 3, 3), placed('gamling', 0, 0), placed('theoden', 1, 0)], [b('eomer', 3, 4), b('eowyn', 6, 7)]));
    const [sam, gamling, theoden] = [unitOf(fight, 'sam', 'A'), unitOf(fight, 'gamling', 'A'), unitOf(fight, 'theoden', 'A')];
    const [eomer, eowyn] = [unitOf(fight, 'eomer', 'B'), unitOf(fight, 'eowyn', 'B')];
    expect(rohanStacks(killOnTick8(fight, eomer, sam))).toEqual([
      [8, gamling.id, 5],
      [8, theoden.id, 5],
      [8, eomer.id, 5],
      [8, eowyn.id, 5],
    ]);
  });

  it('gives +12% at 4 Rohan units', () => {
    const fight = new Fight(input([placed('hama', 3, 3), placed('gamling', 0, 0), placed('eomer', 1, 0), placed('eowyn', 2, 0)], [b('sam', 3, 4), b('legolas', 0, 7)]));
    const [hama, sam] = [unitOf(fight, 'hama', 'A'), unitOf(fight, 'sam', 'B')];
    const stacks = rohanStacks(killOnTick8(fight, hama, sam));
    expect(stacks).toHaveLength(4);
    for (const [, , value] of stacks) expect(value).toBe(12);
    expect(hama.stats.attackSpeed).toBeCloseTo(0.6 * 1.12, 10);
  });

  it('counts monsters falling', () => {
    const fight = new Fight(input([placed('hama', 3, 3), placed('gamling', 0, 0)], [monsterB('goblin', 3, 4), monsterB('warg', 0, 7)]));
    const [hama, gamling, goblin] = [unitOf(fight, 'hama', 'A'), unitOf(fight, 'gamling', 'A'), unitOf(fight, 'goblin', 'B')];
    expect(rohanStacks(killOnTick8(fight, hama, goblin))).toEqual([
      [8, hama.id, 5],
      [8, gamling.id, 5],
    ]);
  });

  it('stacks with each death, without a cap', () => {
    // Háma kills Sam on 8, and then Pippin on (4, 4), next to him too, with his next blow (51 + 7 =
    // 58). Sam on (3, 4) comes first in the tie-break.
    const fight = new Fight(input([placed('hama', 3, 3), placed('gamling', 0, 0)], [b('sam', 3, 4), b('pippin', 4, 4), b('legolas', 0, 7)]));
    const [hama, sam, pippin] = [unitOf(fight, 'hama', 'A'), unitOf(fight, 'sam', 'B'), unitOf(fight, 'pippin', 'B')];
    Object.assign(pippin, { health: 1 });
    killOnTick8(fight, hama, sam);
    const events = stepTo(fight, 99);
    expect(ofType(events, 'death').map((e) => e.unit)).toEqual([pippin.id]);
    expect(hama.stats.attackSpeed).toBeCloseTo(0.6 * 1.1, 10);
  });

  it('gives nothing without the trait', () => {
    const fight = new Fight(input([placed('hama', 3, 3), placed('beregond', 0, 0)], [b('sam', 3, 4), b('legolas', 0, 7)]));
    const [hama, sam] = [unitOf(fight, 'hama', 'A'), unitOf(fight, 'sam', 'B')];
    expect(rohanStacks(killOnTick8(fight, hama, sam))).toEqual([]);
  });

  it('gives nothing when a summon falls', () => {
    // Grishnákh and Gorbag spawn a grunt, on 1 Health. Háma and Gamling hold Oakenshields, so the
    // grunt dies of the damage its first blow sends back (sim-spec 12.4).
    const fight = new Fight(
      input([placed('hama', 3, 3, 1, ['oakenshield']), placed('gamling', 2, 3, 1, ['oakenshield'])], [b('grishnakh', 3, 5), b('gorbag', 0, 7)]),
    );
    const grunt = unitOf(fight, 'orc-grunt', 'B');
    for (const unit of fight.state.units) if (unit !== grunt) stunUntil(fight, unit, 300);
    Object.assign(grunt, { health: 1 });
    const events = stepTo(fight, 200);
    expect(ofType(events, 'death').map((e) => e.unit)).toEqual([grunt.id]);
    expect(rohanStacks(events)).toEqual([]);
  });

  it('gives the same event log for the same input', () => {
    const fight = input([placed('hama', 3, 3), placed('gamling', 2, 3), placed('eomer', 1, 2), placed('theoden', 4, 2)], [b('eowyn', 3, 4), b('theoden', 2, 4), b('legolas', 3, 7)], 3);
    expect(hashEvents(simulateCombat(fight).events)).toBe(hashEvents(simulateCombat(fight).events));
  });
});
