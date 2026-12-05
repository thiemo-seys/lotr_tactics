// Stout hearts, the Hobbit trait (docs/design.md section 4, docs/sim-spec.md sections 6.2, 10.6,
// 12.1, 12.3 and 14): each Hobbit shrugs off its first 1 / 2 / 3 stuns, with a `shrug` event in
// place of the stun's `status`; stun immunity comes first; a shrugged stun interrupts nothing.
//
// Boards are in board coordinates: `b` places a team B unit by its board hex (sim-spec 5).

import { describe, expect, it } from 'vitest';
import { Fight, simulateCombat, type PlacedUnit, type UnitState } from '../src/combat/combat.js';
import type { CombatEvent } from '../src/combat/events.js';
import type { ItemId } from '../src/data/items.js';
import type { UnitId } from '../src/data/units.js';
import type { Team } from '../src/types.js';
import { castsOf, hashEvents, input, ofType, placed, stepTo } from './helpers.js';

const b = (unitId: UnitId, col: number, row: number, items: readonly ItemId[] = []): PlacedUnit => placed(unitId, 6 - col, 7 - row, 1, items);

function unitOf(fight: Fight, unitId: UnitId, team: Team): UnitState {
  return fight.state.units.find((u) => u.unitId === unitId && u.team === team)!;
}

function stunUntil(fight: Fight, unit: UnitState, tick: number): void {
  fight.applyStatus(unit.id, unit.id, { kind: 'stun', seconds: (tick - fight.tick) / 30 });
}

/**
 * The shrugs a unit has left. sim-spec 12.3 says `combat.state` gives each unit's shrugs left but
 * doesn't name the field; this reads it as `shrugs`, the glossary's word for the count.
 */
function shrugsOf(unit: UnitState): number {
  return (unit as unknown as { shrugs: number }).shrugs;
}

const stunsOn = (events: readonly CombatEvent[], unit: UnitState) => ofType(events, 'status').filter((e) => e.target === unit.id && e.status === 'stun');

describe('stout hearts: shrugs at tick 0', () => {
  it.each([
    // design.md section 4: 2 / 4 / 6 Hobbits, +100 / +250 / +450 Health and 1 / 2 / 3 shrugs.
    [['sam', 'pippin'], 1, 100],
    [['sam', 'pippin', 'merry', 'frodo'], 2, 250],
    [['sam', 'pippin', 'merry', 'frodo', 'bilbo', 'gollum'], 3, 450],
  ] as const)('with %j: %i shrugs and +%i Health for each Hobbit, none for anyone else', (hobbits, shrugs, health) => {
    const board = [...hobbits.map((id, col) => placed(id, col, 0)), placed('gimli', 3, 3)];
    const fight = new Fight(input(board, [b('beregond', 3, 7)]));
    for (const id of hobbits) {
      const hobbit = unitOf(fight, id, 'A');
      expect(shrugsOf(hobbit), id).toBe(shrugs);
      expect(hobbit.stats.maxHealth, id).toBe(hobbit.base.maxHealth + health);
      expect(hobbit.health, id).toBe(hobbit.stats.maxHealth);
    }
    expect(shrugsOf(unitOf(fight, 'gimli', 'A'))).toBe(0);
    expect(shrugsOf(unitOf(fight, 'beregond', 'B'))).toBe(0);
  });

  it('gives a lone Hobbit none', () => {
    const fight = new Fight(input([placed('sam', 3, 3), placed('gimli', 2, 3)], [b('beregond', 3, 7)]));
    const sam = unitOf(fight, 'sam', 'A');
    expect(shrugsOf(sam)).toBe(0);
    expect(sam.stats.maxHealth).toBe(sam.base.maxHealth);
  });
});

describe('stout hearts: shrugging stuns', () => {
  /**
   * Sam and Pippin make the Hobbit trait active, so Sam has 1 shrug. Beregond, next to Sam, casts
   * Shield bash on tick 1 (release 13) and again on 16, his ready tick (release 28). Pippin is
   * stunned throughout.
   */
  function bashes(A: PlacedUnit[]) {
    const fight = new Fight(input(A, [b('beregond', 3, 4)]));
    const [sam, beregond] = [unitOf(fight, 'sam', 'A'), unitOf(fight, 'beregond', 'B')];
    for (const unit of fight.state.units) if (unit !== sam && unit !== beregond) stunUntil(fight, unit, 100);
    Object.assign(beregond, { mana: beregond.base.maxMana });
    const first = stepTo(fight, 13);
    const atFirst = { stunned: sam.statuses.has('stun'), shrugs: shrugsOf(sam) };
    stepTo(fight, 15);
    Object.assign(beregond, { mana: beregond.base.maxMana });
    const second = stepTo(fight, 28);
    return { fight, sam, beregond, first, second, atFirst };
  }

  it('spends a shrug on an ability’s stun, with a `shrug` event and no `status`, the step’s damage still landing', () => {
    const { sam, beregond, first, atFirst } = bashes([placed('sam', 3, 3), placed('pippin', 0, 0)]);
    expect(castsOf(first)).toMatchObject([{ tick: 1, unit: beregond.id, releaseTick: 13 }]);
    const tick13 = first.filter((e) => e.tick === 13 && (e.type === 'damage' || e.type === 'shrug' || e.type === 'status'));
    // Shield bash is 1.0 D at cost 1: 200 physical against Sam's Armor 40, 142.86 → 143 (sim-spec 9.1, 10.2).
    expect(tick13).toEqual([
      { type: 'damage', tick: 13, source: beregond.id, target: sam.id, amount: 143, absorbed: 0, damageType: 'physical', crit: false, kind: 'ability' },
      { type: 'shrug', tick: 13, unit: sam.id, source: beregond.id, status: 'stun', left: 0 },
    ]);
    expect(stunsOn(first, sam)).toEqual([]);
    expect(atFirst).toEqual({ stunned: false, shrugs: 0 });
  });

  it('lets stuns take hold once the shrugs are spent', () => {
    const { sam, beregond, second } = bashes([placed('sam', 3, 3), placed('pippin', 0, 0)]);
    expect(castsOf(second)).toMatchObject([{ tick: 16, unit: beregond.id, releaseTick: 28 }]);
    expect(ofType(second, 'shrug')).toEqual([]);
    // 1 s from 28 (sim-spec 12.1).
    expect(stunsOn(second, sam).map((e) => [e.tick, e.source, e.expiresTick])).toEqual([[28, beregond.id, 58]]);
  });

  it('gives no shrugs without the trait: a lone Hobbit is stunned', () => {
    const { sam, beregond, first } = bashes([placed('sam', 3, 3), placed('gimli', 0, 0)]);
    expect(ofType(first, 'shrug')).toEqual([]);
    expect(stunsOn(first, sam).map((e) => [e.tick, e.source, e.expiresTick])).toEqual([[13, beregond.id, 43]]);
  });

  it('shrugs off Elven Rope and the Horn of Helm Hammerhand at tick 0, one shrug each', () => {
    // Four Hobbits, 2 shrugs each. The Rope stuns one of them, the Horn every one.
    const hobbits = ['sam', 'merry', 'pippin', 'frodo'] as const;
    const fight = new Fight({
      ...input([placed('sam', 3, 3), placed('merry', 2, 3), placed('pippin', 1, 0), placed('frodo', 5, 0)], [b('gimli', 3, 4, ['elven-rope'])]),
      gifts: { A: [], B: ['horn-of-helm'] },
    });
    const units = hobbits.map((id) => unitOf(fight, id, 'A'));
    const shrugs = ofType(fight.events, 'shrug');
    expect(shrugs).toHaveLength(5);
    // Elven Rope (step 8) comes before the Horn (step 9), sim-spec 6.2.
    expect(shrugs[0]).toMatchObject({ tick: 0, source: unitOf(fight, 'gimli', 'B').id, status: 'stun', left: 1 });
    for (const unit of units) {
      const own = shrugs.filter((e) => e.unit === unit.id);
      expect(shrugsOf(unit), unit.unitId).toBe(2 - own.length);
      expect(own.map((e) => e.left), unit.unitId).toEqual(own.length === 2 ? [1, 0] : [1]);
      expect(stunsOn(fight.events, unit), unit.unitId).toEqual([]);
      expect(unit.statuses.has('stun'), unit.unitId).toBe(false);
    }
    expect(units.filter((u) => shrugsOf(u) === 0)).toHaveLength(1);
  });

  it('lets stun immunity come first: a stun Miruvor blocks spends no shrug', () => {
    // Gimli's Rope goes to the farthest enemy from (3, 4), axial (1, 4): Sam on (0, 0), 5 away, not
    // Pippin on (3, 3), next to him. Sam's Miruvor (tick 0, step 4) blocks it and the Horn's stun;
    // Pippin shrugs off the Horn's.
    const fight = new Fight({
      ...input([placed('pippin', 3, 3), placed('sam', 0, 0, 1, ['miruvor'])], [b('gimli', 3, 4, ['elven-rope'])]),
      gifts: { A: [], B: ['horn-of-helm'] },
    });
    const [sam, pippin] = [unitOf(fight, 'sam', 'A'), unitOf(fight, 'pippin', 'A')];
    expect(shrugsOf(sam)).toBe(1);
    expect(ofType(fight.events, 'shrug').map((e) => [e.unit, e.left])).toEqual([[pippin.id, 0]]);
    expect(stunsOn(fight.events, sam)).toEqual([]);
    expect(stunsOn(fight.events, pippin)).toEqual([]);
  });
});

describe('stout hearts: interrupts', () => {
  /**
   * Beregond, next to Merry, casts Shield bash on tick 1, landing on 13. Merry casts Barrow-blade on
   * tick 5, so her wind-up runs to 16 and she releases on 17 (sim-spec 10.6). The bash's stun lands
   * in her wind-up.
   */
  function windUp(partner: UnitId) {
    const fight = new Fight(input([placed('merry', 3, 3), placed(partner, 0, 0)], [b('beregond', 3, 4)]));
    const [merry, beregond] = [unitOf(fight, 'merry', 'A'), unitOf(fight, 'beregond', 'B')];
    stunUntil(fight, unitOf(fight, partner, 'A'), 100);
    Object.assign(beregond, { mana: beregond.base.maxMana });
    const events = stepTo(fight, 4);
    Object.assign(merry, { mana: merry.base.maxMana });
    events.push(...stepTo(fight, 20));
    expect(castsOf(events).filter((e) => e.unit === merry.id)).toMatchObject([{ tick: 5, releaseTick: 17 }]);
    const merryAbility = ofType(events, 'damage').filter((e) => e.source === merry.id && e.kind === 'ability');
    return { events, merry, beregond, merryAbility };
  }

  it('isn’t interrupted by a stun it shrugs off in its wind-up: the ability goes off at its release', () => {
    const { events, merry, beregond, merryAbility } = windUp('sam');
    expect(ofType(events, 'shrug')).toMatchObject([{ tick: 13, unit: merry.id, source: beregond.id, left: 0 }]);
    expect(ofType(events, 'interrupt')).toEqual([]);
    expect(merryAbility.map((e) => [e.tick, e.target])).toEqual([[17, beregond.id]]);
  });

  it('is interrupted by the same stun without the trait', () => {
    const { events, merry, beregond, merryAbility } = windUp('gimli');
    expect(ofType(events, 'interrupt')).toEqual([{ type: 'interrupt', tick: 13, unit: merry.id, source: beregond.id, castTick: 5 }]);
    expect(merryAbility).toEqual([]);
  });
});

describe('stout hearts: determinism', () => {
  it('gives the same event log for the same input', () => {
    const fight = {
      ...input([placed('sam', 3, 3), placed('merry', 2, 3), placed('pippin', 1, 0), placed('bilbo', 5, 0)], [b('beregond', 3, 4), b('gandalf', 3, 7), b('dain', 2, 4, ['elven-rope'])], 7),
      gifts: { A: [], B: ['horn-of-helm' as const] },
    };
    expect(hashEvents(simulateCombat(fight).events)).toBe(hashEvents(simulateCombat(fight).events));
  });
});
