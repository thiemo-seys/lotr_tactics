// Stout hearts, the Hobbit trait (docs/design.md section 4, docs/sim-spec.md sections 6.2, 10.6,
// 12.1, 12.3 and 14): each Hobbit shrugs off its first 1 / 2 / 3 stuns, with a `shrug` event in
// place of the stun's `status`; stun immunity comes first; a shrugged stun interrupts nothing.
// Slice A2: the other control effects, a silence, a taunt, a knockback and a throw, are shrugged the
// same way (sim-spec 10.6, Displacement, 12.3 and 15, "Stout hearts on the other control effects").
//
// Boards are in board coordinates: `b` places a team B unit by its board hex (sim-spec 5).

import { describe, expect, it } from 'vitest';
import { Fight, simulateCombat, type PlacedUnit, type UnitState } from '../src/combat/combat.js';
import type { CombatEvent } from '../src/combat/events.js';
import type { ItemId } from '../src/data/items.js';
import type { UnitId } from '../src/data/units.js';
import type { Team } from '../src/types.js';
import { castsOf, displacesOf, hashEvents, input, ofType, placed, shrugEventsOf, statusesOf, stepTo, taunterOf } from './helpers.js';
import { fromOffset, type Hex } from '../src/hex.js';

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
      { type: 'damage', tick: 13, source: beregond.id, target: sam.id, amount: 143, absorbed: 0, damageType: 'physical', crit: false, kind: 'ability', savedBy: null, poison: false },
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

/** Board offset coordinates. */
const at = (col: number, row: number): Hex => fromOffset({ col, row });

describe('stout hearts: the other control effects (slice A2)', () => {
  /**
   * The first unit of `A`, on (3, 3), casts on tick 1, everyone else stunned by themselves (a stun
   * from a unit's own team isn't shrugged), unless `awake` names it. Team B is Merry on (3, 4), next to
   * the caster, and Pippin on (3, 7) by default: two Hobbits, so 1 shrug each and +100 Health (design.md
   * section 4). Merry is a 2-cost skirmisher: 675 Health, Armor and Magic Resist 20 + 5 = 25.
   */
  function control(
    A: readonly PlacedUnit[],
    until: number,
    options: { B?: readonly PlacedUnit[]; awake?: readonly UnitId[]; prepare?: (fight: Fight) => void } = {},
  ) {
    const fight = new Fight(input(A, options.B ?? [b('merry', 3, 4), b('pippin', 3, 7)]));
    const caster = unitOf(fight, A[0]!.unitId as UnitId, 'A');
    for (const unit of fight.state.units) {
      if (unit !== caster && !options.awake?.includes(unit.unitId as UnitId)) stunUntil(fight, unit, 400);
    }
    options.prepare?.(fight);
    Object.assign(caster, { mana: caster.base.maxMana });
    const events = stepTo(fight, until);
    const merry = fight.state.units.find((u) => u.unitId === 'merry');
    return { fight, caster, merry: merry!, events };
  }

  const abilityHits = (events: readonly CombatEvent[], source: UnitState) =>
    ofType(events, 'damage').flatMap((e) => (e.source === source.id && e.kind === 'ability' ? [[e.tick, e.target, e.amount]] : []));

  it('shrugs off the Ringwraith’s silence, with a `shrug` naming it, the shadow’s damage still landing', () => {
    // Black Breath: release 1 + 15 = 16, 1 hex of flight, lands on 19 (sim-spec 10.6). 1.2 D magic at
    // cost 2 is 300: 300 × 100 / 125 = 240 on Merry.
    const { caster, merry, events } = control([placed('ringwraith', 3, 3)], 19);
    expect(abilityHits(events, caster)).toEqual([[19, merry.id, 240]]);
    expect(shrugEventsOf(events)).toEqual([{ type: 'shrug', tick: 19, unit: merry.id, source: caster.id, status: 'silence', left: 0 }]);
    expect(statusesOf(events, 'silence')).toEqual([]);
    expect(shrugsOf(merry)).toBe(0);
  });

  it('shrugs off a silence even with stun immunity: Miruvor doesn’t block a silence', () => {
    // Merry holds Miruvor, stun immunity for 15 s from the start, so he is left awake (a stun would
    // be blocked anyway). Stun immunity stops a stun only (sim-spec 12.3, step 1), so the silence
    // reaches his stout heart and is shrugged.
    const { caster, merry, events } = control([placed('ringwraith', 3, 3)], 19, {
      B: [b('merry', 3, 4, ['miruvor']), b('pippin', 3, 7)],
      awake: ['merry'],
    });
    expect(shrugEventsOf(events)).toEqual([{ type: 'shrug', tick: 19, unit: merry.id, source: caster.id, status: 'silence', left: 0 }]);
    expect(statusesOf(events, 'silence')).toEqual([]);
  });

  it('shrugs off Boromir’s taunt: no `taunt` status and no taunter', () => {
    // Horn of Gondor: release 1 + 12 = 13; Merry is 1 away, within 2.
    const { caster, merry, events } = control([placed('boromir', 3, 3)], 13);
    expect(shrugEventsOf(events)).toEqual([{ type: 'shrug', tick: 13, unit: merry.id, source: caster.id, status: 'taunt', left: 0 }]);
    expect(statusesOf(events, 'taunt')).toEqual([]);
    expect(taunterOf(merry)).toBeNull();
    // The rest of the step lands: his own Armor and Magic Resist.
    expect(ofType(events, 'status').filter((e) => e.target === caster.id && e.status === 'buff').map((e) => [e.tick, e.stat, e.value])).toEqual([
      [13, 'armor', 25],
      [13, 'magicResist', 25],
    ]);
  });

  it('spends no shrug on a taunt whose taunter is untargetable to the Hobbit', () => {
    // Boromir untargetable from tick 0 for 1 s, past his release on 13 (sim-spec 12.3, step 1).
    const { merry, events } = control([placed('boromir', 3, 3)], 13, {
      prepare: (fight) => {
        const boromir = unitOf(fight, 'boromir', 'A');
        fight.applyStatus(boromir.id, boromir.id, { kind: 'untargetable', seconds: 1 });
      },
    });
    expect(shrugEventsOf(events)).toEqual([]);
    expect(statusesOf(events, 'taunt')).toEqual([]);
    expect(shrugsOf(merry)).toBe(1);
    expect(taunterOf(merry)).toBeNull();
  });

  it('shrugs off Sauron’s knockback: no `displace`, the sweep’s damage still landing', () => {
    // Sweep: release 1 + 15 = 16. 1.2 D at cost 5 is 480: 480 × 100 / 125 = 384 on Merry. Pushed from
    // (3, 3), axial (2, 3), he would go towards (2, 5) and (2, 6), both free (sim-spec 10.4), so the
    // knockback would move him: it is shrugged.
    const { caster, merry, events } = control([placed('sauron', 3, 3)], 16);
    expect(abilityHits(events, caster)).toEqual([[16, merry.id, 384]]);
    expect(shrugEventsOf(events)).toEqual([{ type: 'shrug', tick: 16, unit: merry.id, source: caster.id, status: 'knockback', left: 0 }]);
    expect(displacesOf(events)).toEqual([]);
    expect(merry.hex).toEqual(at(3, 4));
  });

  it('spends no shrug on a knockback with no room', () => {
    // Théoden on (3, 3) charges through Merry on (2, 5), 2 away: his line runs (3, 4), (2, 5), (2, 6),
    // and he dashes to (2, 6), the farthest free, from his release on 12 (sim-spec 10.4). He reaches
    // Merry on 12 + 2 × 5 = 22. Pushed from (3, 3), axial (2, 3), with v = (−2, 2), Merry's one hex
    // back is (2, 6), Théoden's since 12: no room, so no displacement and no shrug. 1.0 D at cost 4
    // is 350: 350 × 100 / 125 = 280. Pippin on (6, 7) is off the line.
    const { caster, merry, events } = control([placed('theoden', 3, 3)], 22, { B: [b('merry', 2, 5), b('pippin', 6, 7)] });
    expect(abilityHits(events, caster)).toEqual([[22, merry.id, 280]]);
    expect(shrugEventsOf(events)).toEqual([]);
    expect(displacesOf(events)).toEqual([]);
    expect(shrugsOf(merry)).toBe(1);
  });

  it('shrugs off Treebeard’s throw: the Hobbit stays put and the boulder lands on the area anyway', () => {
    // Merry on (3, 4), the nearest enemy, is the target. Without him, only Pippin on (3, 7), axial
    // (0, 7), counts: every hex within 1 of him scores 1, and the nearest Merry, axial (1, 4), are
    // (3, 6) and (4, 6), 2 away; (3, 6) has the lower column: the centre, free, so the landing hex
    // (sim-spec 10.4, Throw). Release 16, the shrug in place of the `displace`; the lob lands on 39 on
    // the hexes within 1 of (3, 6): Pippin, not Merry, 2 away. 1.0 D at cost 5 is 400: 400 × 100 /
    // 115 = 347.83 → 348 on Pippin (a 1-cost archer, Armor 15).
    const { fight, caster, merry, events } = control([placed('treebeard', 3, 3)], 39);
    const pippin = unitOf(fight, 'pippin', 'B');
    expect(castsOf(events)[0]!.aims[1]!.centre).toEqual(at(3, 6));
    expect(shrugEventsOf(events)).toEqual([{ type: 'shrug', tick: 16, unit: merry.id, source: caster.id, status: 'throw', left: 0 }]);
    expect(displacesOf(events)).toEqual([]);
    expect(merry.hex).toEqual(at(3, 4));
    expect(abilityHits(events, caster)).toEqual([[39, pippin.id, 348]]);
  });

  it('never shrugs Sam’s swap: a Hobbit ally is moved with no shrug spent', () => {
    // Sam and Pippin on team A: 1 shrug each. Pippin on (2, 3), 1 away, on 100 of 550 Health, is the
    // lowest Health % ally within 2. Loyal: release 1 + 12 = 13, both setting off then and arriving
    // 13 + 5 = 18 (sim-spec 10.6, Swaps).
    const fight = new Fight(input([placed('sam', 3, 3), placed('pippin', 2, 3)], [b('gimli', 3, 4)]));
    const [sam, pippin] = [unitOf(fight, 'sam', 'A'), unitOf(fight, 'pippin', 'A')];
    for (const unit of fight.state.units) if (unit !== sam) stunUntil(fight, unit, 400);
    Object.assign(pippin, { health: 100 });
    Object.assign(sam, { mana: sam.base.maxMana });
    const events = stepTo(fight, 18);
    expect(displacesOf(events).map((e) => [e.tick, e.unit, e.kind, e.path, e.arriveTick])).toEqual([
      [13, sam.id, 'swap', [at(3, 3), at(2, 3)], 18],
      [13, pippin.id, 'swap', [at(2, 3), at(3, 3)], 18],
    ]);
    expect(shrugEventsOf(events)).toEqual([]);
    expect(shrugsOf(pippin)).toBe(1);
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
