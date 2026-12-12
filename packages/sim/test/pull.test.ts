import { describe, expect, it } from 'vitest';
import { Fight, simulateCombat, type PlacedUnit, type UnitState } from '../src/combat/combat.js';
import type { CombatEvent } from '../src/combat/events.js';
import type { ItemId } from '../src/data/items.js';
import type { UnitId } from '../src/data/units.js';
import { fromOffset, mirror, type Hex } from '../src/hex.js';
import type { Star, Team } from '../src/types.js';
import { castsOf, displacesOf, hashEvents, input, ofType, placed, shrugEventsOf, stepTo } from './helpers.js';

const at = (col: number, row: number): Hex => fromOffset({ col, row });

const a = (unitId: string, col: number, row: number, items: readonly ItemId[] = [], star: Star = 1): PlacedUnit => placed(unitId as UnitId, col, row, star, items);

const b = (unitId: string, col: number, row: number, items: readonly ItemId[] = [], star: Star = 1): PlacedUnit => placed(unitId as UnitId, 6 - col, 7 - row, star, items);

const OLOG = 'olog-hai';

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

function actions(events: readonly CombatEvent[], unit: UnitState): [number, string][] {
  return events.flatMap((e) => ((e.type === 'attack' || e.type === 'move' || e.type === 'cast') && e.unit === unit.id ? [[e.tick, e.type]] : []));
}

function moves(events: readonly CombatEvent[], unit: UnitState): [number, Hex][] {
  return ofType(events, 'move').flatMap((e) => (e.unit === unit.id ? [[e.tick, e.to]] : []));
}

function pulled(tick: number, unit: UnitState, source: UnitState, path: readonly Hex[], arriveTick: number) {
  return { type: 'displace', tick, unit: unit.id, source: source.id, kind: 'pull', path, departTick: tick, arriveTick };
}

function grip(B: readonly PlacedUnit[], options: { A?: readonly PlacedUnit[]; free?: Readonly<Record<string, number>> } = {}) {
  const fight = new Fight(input([a(OLOG, 3, 3), ...(options.A ?? [])], B));
  const olog = unitOf(fight, OLOG, 'A');
  for (const unit of fight.state.units) if (unit !== olog) stunUntil(fight, unit, options.free?.[unit.unitId] ?? 400);
  fill(olog);
  return { fight, olog };
}

describe('the pull (sim-spec 10.4 and 10.6, Pulls)', () => {
  function haldirGripped() {
    const { fight, olog } = grip([b('haldir', 3, 6)]);
    return { fight, olog, haldir: unitOf(fight, 'haldir', 'B') };
  }

  it('locks the farthest enemy within 3 at the cast, with a `pull` aim landing at release + 5d', () => {
    const { fight, olog, haldir } = haldirGripped();
    const events = stepTo(fight, 15);
    const cast = castsOf(events)[0]!;
    expect(cast).toMatchObject({ tick: 1, unit: olog.id, ability: "Troll's grip", releaseTick: 16, readyTick: 29 });
    expect(cast.aims).toEqual([
      { step: 0, select: 'farthestEnemyWithin', side: 'enemy', delivery: 'pull', units: [{ unit: haldir.id, landTick: 26 }], hexes: [], hits: 1, hitGap: 0, centre: null },
    ]);
    expect(displacesOf(events)).toEqual([]);
    expect(haldir.hex).toEqual(at(3, 6));
    expect(abilityHits(events, olog)).toEqual([]);
  });

  it('drags the unit at the release, its hex the destination from then, and smashes it on arrival; the Olog-hai is ready 3 ticks later', () => {
    const { fight, olog, haldir } = haldirGripped();
    const events = stepTo(fight, 16);
    expect(displacesOf(events)).toEqual([pulled(16, haldir, olog, [at(3, 6), at(3, 4)], 26)]);
    expect(haldir.hex).toEqual(at(3, 4));
    events.push(...stepTo(fight, 25));
    expect(abilityHits(events, olog)).toEqual([]);
    events.push(...stepTo(fight, 30));
    expect(abilityHits(events, olog)).toEqual([[26, haldir.id, 365]]);
    expect(actions(events, olog).filter(([tick]) => tick > 1)[0]![0]).toBe(29);
    expect(olog.hex).toEqual(at(3, 3));
  });

  it('chooses the enemy and the destination with the section 5 tie-break in each side’s perspective', () => {
    const run = (ologTeam: Team) => {
      const theirs = [placed('haldir', 5, 2), placed('gimli', 1, 1)];
      const fight = new Fight(ologTeam === 'A' ? input([a(OLOG, 3, 3)], theirs) : input(theirs, [a(OLOG, 3, 3)]));
      const olog = unitOf(fight, OLOG, ologTeam);
      const enemy: Team = ologTeam === 'A' ? 'B' : 'A';
      for (const unit of fight.state.units) if (unit !== olog) stunUntil(fight, unit, 400);
      fill(olog);
      const events = stepTo(fight, 16);
      return { olog, haldir: unitOf(fight, 'haldir', enemy), events };
    };
    const asA = run('A');
    expect(castsOf(asA.events)[0]!.aims[0]!.units).toEqual([{ unit: asA.haldir.id, landTick: 26 }]);
    expect(displacesOf(asA.events)).toEqual([pulled(16, asA.haldir, asA.olog, [at(1, 5), at(2, 3)], 26)]);
    const asB = run('B');
    expect(asB.olog.hex).toEqual(mirror(at(3, 3)));
    expect(castsOf(asB.events)[0]!.aims[0]!.units).toEqual([{ unit: asB.haldir.id, landTick: 26 }]);
    expect(displacesOf(asB.events)).toEqual([pulled(16, asB.haldir, asB.olog, [mirror(at(1, 5)), mirror(at(2, 3))], 26)]);
  });

  it('does nothing at all with no enemy within 3: no aim units, no damage, the mana spent, ready 3 ticks after the release', () => {
    const { fight, olog } = grip([b('haldir', 3, 7)]);
    const events = stepTo(fight, 1);
    expect(olog.mana).toBe(0);
    events.push(...stepTo(fight, 30));
    const cast = castsOf(events)[0]!;
    expect(cast).toMatchObject({ tick: 1, unit: olog.id, releaseTick: 16, readyTick: 19 });
    expect(cast.aims[0]!.units).toEqual([]);
    expect(abilityHits(events, olog)).toEqual([]);
    expect(displacesOf(events)).toEqual([]);
  });

  it('claims the destination at the cast, so no other unit moves onto it', () => {
    const { fight, olog } = grip([b('haldir', 3, 6), b('gimli', 2, 4)], { free: { gimli: 2 } });
    const [haldir, gimli] = [unitOf(fight, 'haldir', 'B'), unitOf(fight, 'gimli', 'B')];
    const events = stepTo(fight, 16);
    expect(moves(events, gimli)).toHaveLength(1);
    expect(moves(events, gimli)[0]![0]).toBe(2);
    expect(moves(events, gimli)[0]![1]).not.toEqual(at(3, 4));
    expect(displacesOf(events)).toEqual([pulled(16, haldir, olog, [at(3, 6), at(3, 4)], 26)]);
  });

  it('claims it from the pulled unit too, which is pulled from where it stands at the release and arrives at release + 5d', () => {
    const { fight, olog } = grip([b('gimli', 4, 5)], { free: { gimli: 2 } });
    const gimli = unitOf(fight, 'gimli', 'B');
    const events = stepTo(fight, 15);
    expect(castsOf(events)[0]).toMatchObject({ releaseTick: 16, readyTick: 24 });
    expect(castsOf(events)[0]!.aims[0]!.units).toEqual([{ unit: gimli.id, landTick: 21 }]);
    expect(moves(events, gimli).map(([, to]) => to)).not.toContainEqual(at(4, 4));
    const standing = gimli.hex;
    events.push(...stepTo(fight, 22));
    expect(displacesOf(events)).toEqual([pulled(16, gimli, olog, [standing, at(4, 4)], 21)]);
    expect(abilityHits(events, olog)).toEqual([[21, gimli.id, 300]]);
  });

  it('doesn’t move a unit already next to him, and smashes it at the release', () => {
    const { fight, olog } = grip([b('gimli', 3, 4)]);
    const gimli = unitOf(fight, 'gimli', 'B');
    const events = stepTo(fight, 20);
    expect(castsOf(events)[0]).toMatchObject({ releaseTick: 16, readyTick: 19 });
    expect(castsOf(events)[0]!.aims[0]!.units).toEqual([{ unit: gimli.id, landTick: 16 }]);
    expect(displacesOf(events)).toEqual([]);
    expect(abilityHits(events, olog)).toEqual([[16, gimli.id, 300]]);
    expect(gimli.hex).toEqual(at(3, 4));
  });

  it('doesn’t move a Large unit, and smashes it where it stands at the release', () => {
    const { fight, olog } = grip([b('sauron', 3, 6)]);
    const sauron = unitOf(fight, 'sauron', 'B');
    const events = stepTo(fight, 30);
    expect(castsOf(events)[0]).toMatchObject({ releaseTick: 16, readyTick: 19 });
    expect(castsOf(events)[0]!.aims[0]!.units).toEqual([{ unit: sauron.id, landTick: 16 }]);
    expect(displacesOf(events)).toEqual([]);
    expect(abilityHits(events, olog)).toEqual([[16, sauron.id, 280]]);
    expect(sauron.hex).toEqual(at(3, 6));
  });

  it('is shrugged off by a Hobbit with a shrug left, which stays put and is smashed at release + 5d', () => {
    const { fight, olog } = grip([b('pippin', 3, 6), b('sam', 6, 7)]);
    const pippin = unitOf(fight, 'pippin', 'B');
    expect(pippin.shrugs).toBe(1);
    const events = stepTo(fight, 30);
    expect(castsOf(events)[0]!.aims[0]!.units).toEqual([{ unit: pippin.id, landTick: 26 }]);
    expect(shrugEventsOf(events)).toEqual([{ type: 'shrug', tick: 16, unit: pippin.id, source: olog.id, status: 'pull', left: 0 }]);
    expect(displacesOf(events)).toEqual([]);
    expect(pippin.hex).toEqual(at(3, 6));
    expect(abilityHits(events, olog)).toEqual([[26, pippin.id, 365]]);
  });

  it('spends no shrug on a Hobbit already next to him', () => {
    const { fight, olog } = grip([b('pippin', 3, 4), b('sam', 6, 7)]);
    const pippin = unitOf(fight, 'pippin', 'B');
    const events = stepTo(fight, 20);
    expect(shrugEventsOf(events)).toEqual([]);
    expect(pippin.shrugs).toBe(1);
    expect(abilityHits(events, olog)).toEqual([[16, pippin.id, 365]]);
  });

  it('moves no unit that has become untargetable by the release, misses it, and lets the claim lapse at the release', () => {
    const { fight, olog } = grip([b('haldir', 3, 6), b('gimli', 2, 4)], { free: { gimli: 17 } });
    const [haldir, gimli] = [unitOf(fight, 'haldir', 'B'), unitOf(fight, 'gimli', 'B')];
    stepTo(fight, 10);
    fight.applyStatus(haldir.id, haldir.id, { kind: 'untargetable', seconds: 1 });
    const events = stepTo(fight, 30);
    expect(displacesOf(events)).toEqual([]);
    expect(haldir.hex).toEqual(at(3, 6));
    expect(abilityHits(events, olog)).toEqual([]);
    expect(moves(events, gimli)[0]).toEqual([17, at(3, 4)]);
  });

  it('with no free hex next to him, claims nothing, moves no one, and smashes at the release', () => {
    const { fight, olog } = grip([b('haldir', 3, 6), b('gimli', 3, 4), b('dain', 4, 4)], {
      A: [a('gamling', 4, 3), a('hama', 4, 2), a('legolas', 3, 2), a('radagast', 2, 3)],
    });
    const haldir = unitOf(fight, 'haldir', 'B');
    const events = stepTo(fight, 20);
    expect(castsOf(events)[0]).toMatchObject({ releaseTick: 16, readyTick: 19 });
    expect(castsOf(events)[0]!.aims[0]!.units).toEqual([{ unit: haldir.id, landTick: 16 }]);
    expect(displacesOf(events)).toEqual([]);
    expect(abilityHits(events, olog)).toEqual([[16, haldir.id, 365]]);
  });

  it('with no free hex next to him, spends no shrug on a Hobbit, as nothing displaces it', () => {
    const { fight, olog } = grip([b('pippin', 3, 6), b('gimli', 3, 4), b('dain', 4, 4), b('sam', 6, 7)], {
      A: [a('gamling', 4, 3), a('hama', 4, 2), a('legolas', 3, 2), a('radagast', 2, 3)],
    });
    const pippin = unitOf(fight, 'pippin', 'B');
    expect(pippin.shrugs).toBe(1);
    const events = stepTo(fight, 20);
    expect(castsOf(events)[0]!.aims[0]!.units).toEqual([{ unit: pippin.id, landTick: 16 }]);
    expect(shrugEventsOf(events)).toEqual([]);
    expect(pippin.shrugs).toBe(1);
    expect(displacesOf(events)).toEqual([]);
    expect(abilityHits(events, olog)).toEqual([[16, pippin.id, 365]]);
  });

  it('frees the claim and pulls no one when he is interrupted', () => {
    const { fight, olog } = grip([b('haldir', 3, 6), b('gimli', 2, 4)], { free: { gimli: 8 } });
    const [haldir, gimli] = [unitOf(fight, 'haldir', 'B'), unitOf(fight, 'gimli', 'B')];
    const events = stepTo(fight, 7);
    fight.applyStatus(haldir.id, olog.id, { kind: 'stun', seconds: 1 });
    events.push(...stepTo(fight, 30));
    expect(ofType(fight.events, 'interrupt')).toMatchObject([{ tick: 7, unit: olog.id, castTick: 1 }]);
    expect(moves(events, gimli)[0]).toEqual([8, at(3, 4)]);
    expect(displacesOf(events)).toEqual([]);
    expect(abilityHits(events, olog)).toEqual([]);
    expect(haldir.hex).toEqual(at(3, 6));
  });

  it('pulls no one when he dies in his wind-up', () => {
    const { fight, olog } = grip([b('haldir', 3, 6), b('beregond', 4, 4)], { A: [a('gamling', 0, 0)], free: { beregond: 1 } });
    const haldir = unitOf(fight, 'haldir', 'B');
    Object.assign(olog, { health: 1 });
    const events = stepTo(fight, 30);
    expect(ofType(events, 'death')).toMatchObject([{ tick: 8, unit: olog.id }]);
    expect(displacesOf(events)).toEqual([]);
    expect(abilityHits(events, olog)).toEqual([]);
    expect(haldir.hex).toEqual(at(3, 6));
  });

  it('isn’t stopped by a stun on him after the release: the pull and the smash go ahead', () => {
    const { fight, olog, haldir } = haldirGripped();
    const events = stepTo(fight, 17);
    fight.applyStatus(haldir.id, olog.id, { kind: 'stun', seconds: 1 });
    events.push(...stepTo(fight, 30));
    expect(ofType(fight.events, 'interrupt')).toEqual([]);
    expect(displacesOf(events)).toEqual([pulled(16, haldir, olog, [at(3, 6), at(3, 4)], 26)]);
    expect(abilityHits(events, olog)).toEqual([[26, haldir.id, 365]]);
  });

  it('leaves the unit to arrive, unsmashed, when he dies after the release', () => {
    const { fight, olog } = grip([b('haldir', 3, 6), b('beregond', 4, 4)], { A: [a('gamling', 0, 0)], free: { beregond: 17 } });
    const haldir = unitOf(fight, 'haldir', 'B');
    const events = stepTo(fight, 16);
    Object.assign(olog, { health: 1 });
    events.push(...stepTo(fight, 30));
    expect(ofType(events, 'death')).toMatchObject([{ tick: 24, unit: olog.id }]);
    expect(displacesOf(events)).toEqual([pulled(16, haldir, olog, [at(3, 6), at(3, 4)], 26)]);
    expect(haldir.hex).toEqual(at(3, 4));
    expect(abilityHits(events, olog)).toEqual([]);
  });

  it('leaves a pulled unit in its own wind-up its cast', () => {
    const { fight, olog } = grip([b('haldir', 3, 6)], { free: { haldir: 10 } });
    const haldir = unitOf(fight, 'haldir', 'B');
    fill(haldir);
    const events = stepTo(fight, 31);
    expect(castsOf(events).filter((e) => e.unit === haldir.id)).toMatchObject([{ tick: 10, releaseTick: 22 }]);
    expect(displacesOf(events)).toEqual([pulled(16, haldir, olog, [at(3, 6), at(3, 4)], 26)]);
    expect(ofType(fight.events, 'interrupt')).toEqual([]);
    expect(abilityHits(events, haldir)).toEqual([[30, olog.id, 97]]);
  });

  it('gives the same event log for the same input', () => {
    const fight = input([a(OLOG, 3, 3), a('gimli', 2, 3), a('legolas', 3, 0)], [b('haldir', 3, 6), b('pippin', 2, 6), b('sam', 4, 4), b('sauron', 3, 7)], 9);
    expect(hashEvents(simulateCombat(fight).events)).toBe(hashEvents(simulateCombat(fight).events));
  });
});
