import { describe, expect, it } from 'vitest';
import { Fight, simulateCombat, type PlacedUnit, type UnitState } from '../src/combat/combat.js';
import type { CombatEvent } from '../src/combat/events.js';
import { TRAITS } from '../src/data/traits.js';
import type { UnitId } from '../src/data/units.js';
import type { Team } from '../src/types.js';
import { castsOf, hashEvents, input, ofType, placed, stepTo } from './helpers.js';

const b = (unitId: UnitId, col: number, row: number): PlacedUnit => placed(unitId, 6 - col, 7 - row);

function unitOf(fight: Fight, unitId: UnitId, team: Team): UnitState {
  return fight.state.units.find((u) => u.unitId === unitId && u.team === team)!;
}

function stunUntil(fight: Fight, unit: UnitState, tick: number): void {
  fight.applyStatus(unit.id, unit.id, { kind: 'stun', seconds: (tick - fight.tick) / 30 });
}

function fill(unit: UnitState): void {
  Object.assign(unit, { mana: unit.base.maxMana });
}

const istariStacks = (events: readonly CombatEvent[]) =>
  ofType(events, 'status').filter((e) => (e as { trait?: string | null }).trait === 'istari');

describe('growing power', () => {
  it('has one breakpoint, at 2', () => {
    expect(TRAITS.istari.breakpoints).toEqual([2]);
  });

  it('gives every living Istari +12 Ability Power at the release, in action-slot order, and its lob lands with it', () => {
    const fight = new Fight(input([placed('radagast', 3, 0), placed('gandalf', 4, 0)], [b('gimli', 3, 4)]));
    const [radagast, gandalf, gimli] = [unitOf(fight, 'radagast', 'A'), unitOf(fight, 'gandalf', 'A'), unitOf(fight, 'gimli', 'B')];
    stunUntil(fight, gimli, 100);
    fill(radagast);
    const events = stepTo(fight, 39);
    expect(castsOf(events).filter((e) => e.unit === radagast.id)).toMatchObject([{ tick: 1, ability: 'Flock', releaseTick: 16 }]);
    expect(istariStacks(events)).toEqual([
      expect.objectContaining({ tick: 16, target: radagast.id, status: 'buff', stat: 'abilityPower', value: 12, expiresTick: null, trait: 'istari' }),
      expect.objectContaining({ tick: 16, target: gandalf.id, status: 'buff', stat: 'abilityPower', value: 12, expiresTick: null, trait: 'istari' }),
    ]);
    expect([radagast.stats.abilityPower, gandalf.stats.abilityPower]).toEqual([132, 132]);
    expect(ofType(events, 'damage').filter((e) => e.source === radagast.id && e.kind === 'ability').map((e) => [e.tick, e.target, e.amount, e.damageType])).toEqual([
      [39, gimli.id, 189, 'magic'],
    ]);
  });

  it('gives nothing without the trait', () => {
    const fight = new Fight(input([placed('radagast', 3, 0), placed('saruman', 4, 0)], [b('gimli', 3, 4)]));
    const [radagast, gimli] = [unitOf(fight, 'radagast', 'A'), unitOf(fight, 'gimli', 'B')];
    stunUntil(fight, gimli, 100);
    fill(radagast);
    const events = stepTo(fight, 39);
    expect(istariStacks(events)).toEqual([]);
    expect(radagast.stats.abilityPower).toBe(120);
    expect(ofType(events, 'damage').filter((e) => e.source === radagast.id && e.kind === 'ability').map((e) => e.amount)).toEqual([171]);
  });

  it('comes after a strike’s own effects, so the cast’s strike doesn’t have it and the next one does', () => {
    const fight = new Fight(input([placed('gandalf', 3, 0), placed('radagast', 5, 0)], [b('gimli', 3, 4)]));
    const [gandalf, gimli] = [unitOf(fight, 'gandalf', 'A'), unitOf(fight, 'gimli', 'B')];
    stunUntil(fight, gimli, 100);
    fill(gandalf);
    const events = stepTo(fight, 21);
    fill(gandalf);
    events.push(...stepTo(fight, 40));
    expect(castsOf(events).filter((e) => e.unit === gandalf.id)).toMatchObject([
      { tick: 1, releaseTick: 19 },
      { tick: 22, releaseTick: 40 },
    ]);
    const strikes = ofType(events, 'damage').filter((e) => e.source === gandalf.id && e.kind === 'ability');
    expect(strikes.map((e) => [e.tick, e.amount])).toEqual([
      [19, 343],
      [40, 377],
    ]);
    const firstStack = events.indexOf(istariStacks(events)[0]!);
    expect(events.indexOf(strikes[0]!)).toBeLessThan(firstStack);
    expect(istariStacks(events).map((e) => e.tick)).toEqual([19, 19, 40, 40]);
  });

  it('goes to every living Istari, both at its one breakpoint, and to no other ally', () => {
    const fight = new Fight(input([placed('radagast', 3, 0), placed('gandalf', 1, 0), placed('saruman', 5, 0), placed('elrond', 6, 0)], [b('gimli', 3, 4)]));
    const [gandalf, radagast] = (['gandalf', 'radagast'] as const).map((id) => unitOf(fight, id, 'A'));
    stunUntil(fight, unitOf(fight, 'gimli', 'B'), 100);
    fill(radagast!);
    const stacks = istariStacks(stepTo(fight, 16));
    expect(stacks.map((e) => [e.tick, e.target, e.value])).toEqual([gandalf, radagast].map((u) => [16, u!.id, 12]));
  });

  it('gives nothing for an interrupted cast, and comes when the cast goes off again', () => {
    const fight = new Fight(input([placed('radagast', 3, 3), placed('gandalf', 0, 0)], [b('beregond', 3, 4)]));
    const [radagast, beregond] = [unitOf(fight, 'radagast', 'A'), unitOf(fight, 'beregond', 'B')];
    fill(radagast);
    fill(beregond);
    const events = stepTo(fight, 57);
    expect(ofType(events, 'interrupt')).toMatchObject([{ tick: 13, unit: radagast.id, castTick: 1 }]);
    expect(istariStacks(events)).toEqual([]);
    events.push(...stepTo(fight, 58));
    expect(castsOf(events).filter((e) => e.unit === radagast.id).map((e) => [e.tick, e.releaseTick])).toEqual([
      [1, 16],
      [43, 58],
    ]);
    expect(istariStacks(events).map((e) => e.tick)).toEqual([58, 58]);
  });

  it('gives nothing when the caster dies in its wind-up', () => {
    const fight = new Fight(input([placed('radagast', 3, 3), placed('gandalf', 0, 0)], [b('beregond', 3, 4)]));
    const [radagast, gandalf, beregond] = [unitOf(fight, 'radagast', 'A'), unitOf(fight, 'gandalf', 'A'), unitOf(fight, 'beregond', 'B')];
    Object.assign(radagast, { health: 1 });
    fill(radagast);
    fill(beregond);
    const events = stepTo(fight, 30);
    expect(ofType(events, 'death')).toMatchObject([{ tick: 13, unit: radagast.id }]);
    expect(istariStacks(events)).toEqual([]);
    expect(gandalf.stats.abilityPower).toBe(120);
  });

  it('gives the Istari no mana each second', () => {
    const fight = new Fight(input([placed('radagast', 3, 0), placed('gandalf', 4, 0)], [b('gimli', 3, 4)]));
    const [radagast, gandalf, gimli] = [unitOf(fight, 'radagast', 'A'), unitOf(fight, 'gandalf', 'A'), unitOf(fight, 'gimli', 'B')];
    fight.applyStatus(gimli.id, gimli.id, { kind: 'stun', seconds: 45 });
    fight.applyStatus(gimli.id, gimli.id, { kind: 'untargetable', seconds: 45 });
    for (const tick of [30, 60, 90]) {
      stepTo(fight, tick);
      expect([radagast.mana, gandalf.mana], `tick ${tick}`).toEqual([20, 20]);
    }
  });

  it('gives the same event log for the same input', () => {
    const fight = input([placed('gandalf', 3, 0), placed('saruman', 4, 0), placed('radagast', 2, 0), placed('gimli', 3, 3)], [b('beregond', 3, 4), b('legolas', 3, 7)], 5);
    expect(hashEvents(simulateCombat(fight).events)).toBe(hashEvents(simulateCombat(fight).events));
  });
});
