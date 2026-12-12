import { describe, expect, it } from 'vitest';
import { Fight, simulateCombat, type PlacedUnit, type StatusEffect, type UnitState } from '../src/combat/combat.js';
import type { CombatEvent } from '../src/combat/events.js';
import type { ItemId } from '../src/data/items.js';
import type { UnitId } from '../src/data/units.js';
import type { Star, Team } from '../src/types.js';
import { castsOf, hashEvents, input, ofType, placed, shrugEventsOf, statusesOf, stepTo } from './helpers.js';

const a = (unitId: string, col: number, row: number, items: readonly ItemId[] = [], star: Star = 1): PlacedUnit => placed(unitId as UnitId, col, row, star, items);
const b = (unitId: string, col: number, row: number, items: readonly ItemId[] = [], star: Star = 1): PlacedUnit => placed(unitId as UnitId, 6 - col, 7 - row, star, items);

function unitOf(fight: Fight, unitId: string, team: Team): UnitState {
  return fight.state.units.find((u) => u.unitId === unitId && u.team === team)!;
}

function stunUntil(fight: Fight, unit: UnitState, tick: number): void {
  fight.applyStatus(unit.id, unit.id, { kind: 'stun', seconds: (tick - fight.tick) / 30 });
}

function fill(unit: UnitState): void {
  Object.assign(unit, { mana: unit.base.maxMana });
}

function despair(fight: Fight, source: UnitState, target: UnitState, pct: number, seconds: number): void {
  fight.applyStatus(source.id, target.id, { kind: 'despair', pct, seconds } as unknown as StatusEffect);
}

function abilityHits(events: readonly CombatEvent[], source: UnitState): [number, number, number][] {
  return ofType(events, 'damage').flatMap((e) => (e.source === source.id && e.kind === 'ability' ? [[e.tick, e.target, e.amount]] : []));
}

function casting(casterId: string, A: readonly PlacedUnit[], B: readonly PlacedUnit[]) {
  const fight = new Fight(input(A, B));
  const caster = unitOf(fight, casterId, 'A');
  for (const unit of fight.state.units) if (unit !== caster) stunUntil(fight, unit, 400);
  fill(caster);
  return { fight, caster };
}

describe('the Herald’s tokens (sim-spec 10.5)', () => {
  it('puts Despair of 25% for 4 s on the target and the enemies next to it, with a `status` event of `despair`', () => {
    const { fight, caster: mouth } = casting('mouth-of-sauron', [a('mouth-of-sauron', 3, 1)], [b('gimli', 3, 4), b('dain', 4, 4), b('haldir', 0, 7)]);
    const [gimli, dain, haldir] = [unitOf(fight, 'gimli', 'B'), unitOf(fight, 'dain', 'B'), unitOf(fight, 'haldir', 'B')];
    const events = stepTo(fight, 16);
    expect(castsOf(events)).toMatchObject([{ tick: 1, unit: mouth.id, ability: "The Herald's tokens", releaseTick: 16, readyTick: 19 }]);
    const despairs = statusesOf(events, 'despair').sort((x, y) => x.target - y.target);
    expect(despairs).toEqual(
      [gimli, dain]
        .sort((x, y) => x.id - y.id)
        .map((unit) => expect.objectContaining({ tick: 16, source: mouth.id, target: unit.id, status: 'despair', stat: null, value: 25, expiresTick: 136 })),
    );
    expect(despairs.map((e) => e.target)).not.toContain(haldir.id);
    expect(abilityHits(events, mouth).sort((x, y) => x[1] - y[1])).toEqual(
      [
        [16, gimli.id, 200],
        [16, dain.id, 181],
      ].sort((x, y) => x[1]! - y[1]!),
    );
  });

  it('isn’t stopped by stout hearts or stun immunity', () => {
    const { fight } = casting('mouth-of-sauron', [a('mouth-of-sauron', 3, 1)], [b('pippin', 3, 4), b('sam', 4, 4)]);
    const [pippin, sam] = [unitOf(fight, 'pippin', 'B'), unitOf(fight, 'sam', 'B')];
    fight.applyStatus(sam.id, sam.id, { kind: 'stunImmune', seconds: 10 });
    const events = stepTo(fight, 16);
    expect(statusesOf(events, 'despair').map((e) => e.target).sort()).toEqual([pippin.id, sam.id].sort());
    expect(shrugEventsOf(events)).toEqual([]);
    expect([pippin.shrugs, sam.shrugs]).toEqual([1, 1]);
  });
});

describe('Despair on the damage a unit deals (sim-spec 9.1)', () => {
  function wormtongue() {
    const { fight, caster: grima } = casting('grima', [a('grima', 3, 1)], [b('gimli', 3, 4)]);
    return { fight, grima, gimli: unitOf(fight, 'gimli', 'B') };
  }

  it('cuts ability damage by its percent', () => {
    const { fight, grima, gimli } = wormtongue();
    despair(fight, gimli, grima, 25, 4);
    expect(abilityHits(stepTo(fight, 16), grima)).toEqual([[16, gimli.id, 86]]);
  });

  it('is taken off the amps, so a unit with +15% in 25% Despair deals 90%', () => {
    const run = (pct: number) => {
      const { fight, caster: ringwraith } = casting('ringwraith', [a('ringwraith', 3, 1), a('sauron', 0, 0)], [b('gimli', 3, 4)]);
      if (pct > 0) despair(fight, ringwraith, ringwraith, pct, 4);
      return abilityHits(stepTo(fight, 40), ringwraith).map(([, , amount]) => amount);
    };
    expect(run(0)).toEqual([246]);
    expect(run(25)).toEqual([193]);
  });

  it('can’t take the damage below 0', () => {
    const { fight, grima, gimli } = wormtongue();
    despair(fight, gimli, grima, 150, 4);
    stepTo(fight, 16);
    expect(gimli.health).toBe(gimli.stats.maxHealth);
  });

  it('cuts basic attacks too', () => {
    const fight = new Fight(input([a('haldir', 3, 1)], [b('gimli', 3, 4)]));
    const [haldir, gimli] = [unitOf(fight, 'haldir', 'A'), unitOf(fight, 'gimli', 'B')];
    stunUntil(fight, gimli, 400);
    despair(fight, gimli, haldir, 25, 30);
    const hits = ofType(stepTo(fight, 240), 'damage').filter((e) => e.source === haldir.id && e.kind === 'attack' && !e.crit);
    expect(hits.length).toBeGreaterThan(0);
    for (const hit of hits) expect(hit.amount).toBe(25);
  });

  it('applies only the strongest, a weaker one acting once the stronger ends, each with its own event', () => {
    const { fight, grima, gimli } = wormtongue();
    despair(fight, gimli, grima, 50, 1);
    despair(fight, gimli, grima, 25, 4);
    expect(statusesOf(fight.events, 'despair').map((e) => [e.tick, e.value, e.expiresTick])).toEqual([
      [0, 50, 30],
      [0, 25, 120],
    ]);
    const events = stepTo(fight, 40);
    fill(grima);
    events.push(...stepTo(fight, 56));
    expect(castsOf(events).map((e) => [e.tick, e.releaseTick])).toEqual([
      [1, 16],
      [41, 56],
    ]);
    expect(abilityHits(events, grima)).toEqual([
      [16, gimli.id, 57],
      [56, gimli.id, 86],
    ]);
  });

  it('isn’t shortened by overtime', () => {
    const fight = new Fight(input([a('grima', 3, 1)], [b('gimli', 3, 4)]));
    const [grima, gimli] = [unitOf(fight, 'grima', 'A'), unitOf(fight, 'gimli', 'B')];
    for (const unit of [grima, gimli]) fight.applyStatus(unit.id, unit.id, { kind: 'stun', seconds: 40 });
    stepTo(fight, 960);
    const before = fight.events.length;
    despair(fight, grima, gimli, 25, 4);
    fight.applyStatus(grima.id, gimli.id, { kind: 'slow', pct: 25, seconds: 4 });
    const added = fight.events.slice(before);
    expect(statusesOf(added, 'despair').map((e) => e.expiresTick)).toEqual([1080]);
    expect(statusesOf(added, 'slow').map((e) => e.expiresTick)).toEqual([1056]);
  });

  function arrowFromTheDead(despairSeconds: number) {
    const fight = new Fight(input([a('beregond', 3, 3), a('gimli', 3, 0)], [b('haldir', 3, 4), b('gamling', 6, 7)]));
    const [beregond, gimli, haldir] = [unitOf(fight, 'beregond', 'A'), unitOf(fight, 'gimli', 'A'), unitOf(fight, 'haldir', 'B')];
    stunUntil(fight, beregond, 14);
    stunUntil(fight, gimli, 400);
    stunUntil(fight, unitOf(fight, 'gamling', 'B'), 400);
    Object.assign(haldir, { health: 1 });
    fill(haldir);
    despair(fight, beregond, haldir, 25, despairSeconds);
    const events = stepTo(fight, 24);
    return { haldir, gimli, events };
  }

  it('cuts a projectile whose source has died, with the Despair it had', () => {
    const { haldir, gimli, events } = arrowFromTheDead(30);
    expect(ofType(events, 'death').map((e) => [e.tick, e.unit])).toEqual([[21, haldir.id]]);
    expect(abilityHits(events, haldir).filter(([, target]) => target === gimli.id)).toEqual([[23, gimli.id, 75]]);
  });

  it('uses the Despair the source had when it died, even one that would have ended before the projectile lands', () => {
    const { haldir, gimli, events } = arrowFromTheDead(22 / 30);
    expect(ofType(events, 'death').map((e) => [e.tick, e.unit])).toEqual([[21, haldir.id]]);
    expect(abilityHits(events, haldir).filter(([, target]) => target === gimli.id)).toEqual([[23, gimli.id, 75]]);
  });

  it('gives the same event log for the same input', () => {
    const fight = input([a('mouth-of-sauron', 3, 1), a('gimli', 3, 3), a('legolas', 0, 0)], [b('aragorn', 3, 4), b('gandalf', 2, 7), b('beregond', 4, 4)], 6);
    expect(hashEvents(simulateCombat(fight).events)).toBe(hashEvents(simulateCombat(fight).events));
  });
});
