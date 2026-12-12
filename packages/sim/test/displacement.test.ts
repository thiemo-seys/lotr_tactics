import { describe, expect, it } from 'vitest';
import { select, type AbilityUnit, type SelectionContext } from '../src/combat/abilities.js';
import { Fight, simulateCombat, type PlacedUnit, type UnitState } from '../src/combat/combat.js';
import type { CombatEvent } from '../src/combat/events.js';
import type { ItemId } from '../src/data/items.js';
import type { Selector, UnitId } from '../src/data/units.js';
import { fromOffset, mirror, type Hex } from '../src/hex.js';
import type { Team } from '../src/types.js';
import { castsOf, dashesOf, displacesOf, hashEvents, input, ofType, placed, stepTo, type Displace } from './helpers.js';

const at = (col: number, row: number): Hex => fromOffset({ col, row });

const b = (unitId: UnitId, col: number, row: number, items: readonly ItemId[] = []): PlacedUnit => placed(unitId, 6 - col, 7 - row, 1, items);

function on(fight: Fight, team: Team, col: number, row: number): UnitState {
  const hex = at(col, row);
  return fight.state.units.find((u) => u.team === team && u.hex.q === hex.q && u.hex.r === hex.r)!;
}

function unitOf(fight: Fight, unitId: UnitState['unitId'], team: Team): UnitState {
  return fight.state.units.find((u) => u.unitId === unitId && u.team === team)!;
}

function stunUntil(fight: Fight, unit: UnitState, tick: number): void {
  fight.applyStatus(unit.id, unit.id, { kind: 'stun', seconds: (tick - fight.tick) / 30 });
}

function fill(unit: UnitState): void {
  Object.assign(unit, { mana: unit.base.maxMana });
}

function healthPct(unit: UnitState, pct: number): void {
  Object.assign(unit, { health: Math.round((unit.stats.maxHealth * pct) / 100) });
}

function actions(events: readonly CombatEvent[], unit: UnitState): [number, string][] {
  return events.flatMap((e) => ((e.type === 'attack' || e.type === 'move' || e.type === 'cast') && e.unit === unit.id ? [[e.tick, e.type]] : []));
}

function abilityHits(events: readonly CombatEvent[], source: UnitState): [number, number, number][] {
  return ofType(events, 'damage').flatMap((e) => (e.source === source.id && e.kind === 'ability' ? [[e.tick, e.target, e.amount]] : []));
}

function moves(events: readonly CombatEvent[], unit: UnitState): [number, Hex][] {
  return ofType(events, 'move').flatMap((e) => (e.unit === unit.id ? [[e.tick, e.to]] : []));
}

function displace(tick: number, unit: UnitState, source: UnitState, kind: Displace['kind'], path: readonly Hex[], arriveTick: number): Displace {
  return { type: 'displace', tick, unit: unit.id, source: source.id, kind, path, departTick: tick, arriveTick };
}

describe('knockback (sim-spec 10.4 and 10.6)', () => {
  function sweepAtTheEdge() {
    const fight = new Fight(input([placed('sauron', 1, 3)], [b('eomer', 1, 4), b('legolas', 0, 5)]));
    const [sauron, eomer, legolas] = [unitOf(fight, 'sauron', 'A'), unitOf(fight, 'eomer', 'B'), unitOf(fight, 'legolas', 'B')];
    stunUntil(fight, eomer, 16);
    stunUntil(fight, legolas, 16);
    fill(sauron);
    const events = stepTo(fight, 16);
    stunUntil(fight, sauron, 400);
    return { fight, sauron, eomer, legolas, events };
  }

  it('lands the damage on every unit first, then pushes the farthest first, each path stopping before the board’s edge or a unit', () => {
    const { sauron, eomer, legolas, events } = sweepAtTheEdge();
    expect(abilityHits(events, sauron).sort((x, y) => x[1] - y[1])).toEqual(
      [
        [16, eomer.id, 343],
        [16, legolas.id, 356],
      ].sort((x, y) => x[1]! - y[1]!),
    );
    expect(displacesOf(events)).toEqual([
      displace(16, legolas, sauron, 'knockback', [at(0, 5), at(0, 6)], 21),
      displace(16, eomer, sauron, 'knockback', [at(1, 4), at(0, 5)], 21),
    ]);
    const tick16 = events.filter((e) => e.tick === 16).map((e) => e.type as string);
    expect(tick16.lastIndexOf('damage')).toBeLessThan(tick16.indexOf('displace'));
  });

  it('moves no unit the blow kills, and a dead unit’s hex doesn’t block another’s path', () => {
    const fight = new Fight(input([placed('sauron', 1, 3)], [b('eomer', 1, 4), b('legolas', 0, 5)]));
    const [sauron, eomer, legolas] = [unitOf(fight, 'sauron', 'A'), unitOf(fight, 'eomer', 'B'), unitOf(fight, 'legolas', 'B')];
    stunUntil(fight, eomer, 16);
    stunUntil(fight, legolas, 16);
    Object.assign(legolas, { health: 1 });
    fill(sauron);
    const events = stepTo(fight, 16);
    expect(ofType(events, 'death').map((e) => e.unit)).toEqual([legolas.id]);
    expect(displacesOf(events)).toEqual([displace(16, eomer, sauron, 'knockback', [at(1, 4), at(0, 5), at(0, 6)], 26)]);
    expect(eomer.hex).toEqual(at(0, 6));
  });

  it('gives the unit its new hex as it sets off, and keeps it busy until it arrives, with no recovery', () => {
    const { fight, eomer, legolas, events } = sweepAtTheEdge();
    expect([legolas.hex, eomer.hex]).toEqual([at(0, 6), at(0, 5)]);
    events.push(...stepTo(fight, 25));
    for (const unit of [eomer, legolas]) expect(actions(events, unit)[0], unit.unitId).toEqual([21, 'attack']);
  });

  const SAURON_A = [placed('sauron', 2, 3)];
  const ENEMIES_B = [b('gimli', 3, 4), b('eomer', 4, 4)];

  function sweep(A: readonly PlacedUnit[], B: readonly PlacedUnit[]) {
    const fight = new Fight(input(A, B));
    const sauron = fight.state.units.find((u) => u.unitId === 'sauron')!;
    for (const unit of fight.state.units) if (unit !== sauron) stunUntil(fight, unit, 400);
    fill(sauron);
    const events = stepTo(fight, 16);
    const find = (id: UnitId) => fight.state.units.find((u) => u.unitId === id)!;
    return { sauron, gimli: find('gimli'), eomer: find('eomer'), events };
  }

  it('pushes along the direction with the largest whole-number dot product, a tie going to the earlier direction', () => {
    const { sauron, gimli, eomer, events } = sweep(SAURON_A, ENEMIES_B);
    expect(displacesOf(events)).toEqual([
      displace(16, eomer, sauron, 'knockback', [at(4, 4), at(5, 4), at(6, 4)], 26),
      displace(16, gimli, sauron, 'knockback', [at(3, 4), at(3, 5), at(4, 6)], 26),
    ]);
  });

  it('pushes the same way in team B’s mirrored perspective', () => {
    const { sauron, gimli, eomer, events } = sweep(ENEMIES_B, SAURON_A);
    expect(sauron.team).toBe('B');
    const mirrored = (path: readonly Hex[]) => path.map(mirror);
    expect(displacesOf(events)).toEqual([
      displace(16, eomer, sauron, 'knockback', mirrored([at(4, 4), at(5, 4), at(6, 4)]), 26),
      displace(16, gimli, sauron, 'knockback', mirrored([at(3, 4), at(3, 5), at(4, 6)]), 26),
    ]);
  });

  it('stops before a hex claimed by a dash still winding up', () => {
    const run = (claim: boolean) => {
      const fight = new Fight(input([placed('sauron', 3, 3), placed('grishnakh', 5, 3)], [b('gimli', 4, 4), b('haldir', 4, 6)]));
      const [sauron, grishnakh, gimli] = [unitOf(fight, 'sauron', 'A'), unitOf(fight, 'grishnakh', 'A'), unitOf(fight, 'gimli', 'B')];
      stunUntil(fight, gimli, 400);
      stunUntil(fight, unitOf(fight, 'haldir', 'B'), 400);
      stunUntil(fight, grishnakh, claim ? 10 : 400);
      fill(sauron);
      if (claim) fill(grishnakh);
      const events = stepTo(fight, 17);
      return { sauron, grishnakh, gimli, events };
    };
    const free = run(false);
    expect(displacesOf(free.events)).toEqual([displace(16, free.gimli, free.sauron, 'knockback', [at(4, 4), at(4, 5), at(5, 6)], 26)]);
    const claimed = run(true);
    expect(dashesOf(claimed.events)).toMatchObject([{ tick: 10, unit: claimed.grishnakh.id, to: at(4, 5), departTick: 21 }]);
    expect(displacesOf(claimed.events)).toEqual([]);
    expect(claimed.gimli.hex).toEqual(at(4, 4));
  });

  it('pushes a unit in the middle of a move on from its destination', () => {
    const fight = new Fight(input([placed('sauron', 3, 3)], [b('gimli', 5, 6)]));
    const [sauron, gimli] = [unitOf(fight, 'sauron', 'A'), unitOf(fight, 'gimli', 'B')];
    stunUntil(fight, gimli, 5);
    fill(sauron);
    const events = stepTo(fight, 16);
    stunUntil(fight, sauron, 400);
    expect(moves(events, gimli)).toEqual([[5, at(4, 5)]]);
    expect(displacesOf(events)).toEqual([displace(16, gimli, sauron, 'knockback', [at(4, 5), at(5, 6), at(5, 7)], 26)]);
    expect(gimli.hex).toEqual(at(5, 7));
    events.push(...stepTo(fight, 30));
    expect(actions(events, gimli).filter(([tick]) => tick > 5)).toEqual([[26, 'move']]);
  });

  it('pushes away from the start of Théoden’s line, not from where he stands', () => {
    const fight = new Fight(input([placed('theoden', 3, 3)], [b('gimli', 3, 4)]));
    const [theoden, gimli] = [unitOf(fight, 'theoden', 'A'), unitOf(fight, 'gimli', 'B')];
    stunUntil(fight, gimli, 400);
    fill(theoden);
    const events = stepTo(fight, 30);
    expect(dashesOf(events)).toMatchObject([{ tick: 1, unit: theoden.id, from: at(3, 3), to: at(2, 6), departTick: 12, arriveTick: 27 }]);
    expect(abilityHits(events, theoden)).toEqual([[17, gimli.id, 250]]);
    expect(displacesOf(events)).toEqual([displace(17, gimli, theoden, 'knockback', [at(3, 4), at(2, 5)], 22)]);
    expect(ofType(events, 'status').filter((e) => e.source === theoden.id)).toEqual([]);
  });

  it('doesn’t move a unit with no room, and emits nothing for it (the sim-spec 10.6 example)', () => {
    const fight = new Fight(input([placed('theoden', 3, 3)], [b('gimli', 2, 5)]));
    const [theoden, gimli] = [unitOf(fight, 'theoden', 'A'), unitOf(fight, 'gimli', 'B')];
    stunUntil(fight, gimli, 400);
    fill(theoden);
    const events = stepTo(fight, 30);
    expect(dashesOf(events)).toMatchObject([{ to: at(2, 6), departTick: 12, arriveTick: 27 }]);
    expect(abilityHits(events, theoden)).toEqual([[22, gimli.id, 250]]);
    expect(displacesOf(events)).toEqual([]);
    expect(gimli.hex).toEqual(at(2, 5));
  });

  it.each([
    ['treebeard', b('treebeard', 3, 4), 300],
    ['the Cave Troll', { unitId: 'cave-troll', star: 1, col: 3, row: 3, items: [] } satisfies PlacedUnit, 343],
  ] as const)('doesn’t move a Large unit, %s, which takes the damage', (_, enemy, amount) => {
    const fight = new Fight(input([placed('sauron', 3, 3)], [enemy]));
    const [sauron, large] = [unitOf(fight, 'sauron', 'A'), fight.state.units.find((u) => u.team === 'B')!];
    stunUntil(fight, large, 400);
    fill(sauron);
    const events = stepTo(fight, 17);
    expect(abilityHits(events, sauron)).toEqual([[16, large.id, amount]]);
    expect(displacesOf(events)).toEqual([]);
    expect(large.hex).toEqual(at(3, 4));
  });
});

describe('swap: Sam’s Loyal (sim-spec 10.4 and 10.6, Swaps)', () => {
  function loyal(options: { mStunnedUntil?: number; samHealthPct?: number; eomer?: 'moves' | 'stays'; haldirFree?: boolean } = {}) {
    const fight = new Fight(
      input([placed('sam', 4, 2), placed('eomer', 3, 3), placed('balin', 3, 2), placed('legolas', 6, 0)], [b('haldir', 5, 5)]),
    );
    const [sam, eomer, balin, legolas, haldir] = [
      unitOf(fight, 'sam', 'A'),
      unitOf(fight, 'eomer', 'A'),
      unitOf(fight, 'balin', 'A'),
      unitOf(fight, 'legolas', 'A'),
      unitOf(fight, 'haldir', 'B'),
    ];
    healthPct(sam, options.samHealthPct ?? 20);
    healthPct(eomer, 50);
    healthPct(legolas, 10);
    stunUntil(fight, legolas, 400);
    stunUntil(fight, eomer, (options.eomer ?? 'moves') === 'moves' ? 5 : 400);
    stunUntil(fight, balin, options.mStunnedUntil ?? 6);
    if (!options.haldirFree) stunUntil(fight, haldir, 400);
    fill(sam);
    return { fight, sam, eomer, balin, legolas, haldir };
  }

  it('locks the ally with the lowest Health % within 2, the caster left out, and claims the two hexes at the cast', () => {
    const { fight, sam, eomer } = loyal();
    const events = stepTo(fight, 12);
    expect(castsOf(events)).toMatchObject([{ tick: 1, unit: sam.id, ability: 'Loyal', releaseTick: 13, readyTick: 21 }]);
    expect(castsOf(events)[0]!.aims).toEqual([
      { step: 0, select: 'lowestHealthPctAllyWithin', side: 'ally', delivery: 'strike', units: [{ unit: eomer.id, landTick: 13 }], hexes: [], hits: 1, hitGap: 0, centre: null },
    ]);
    expect(moves(events, eomer)).toEqual([[5, at(4, 3)]]);
    expect(ofType(events, 'move').filter((e) => e.to.q === at(3, 3).q && e.to.r === at(3, 3).r)).toEqual([]);
    expect(sam.hex).toEqual(at(4, 2));
  });

  it('sets both off at the release, Sam first, each arriving 5d ticks later from wherever it stands, and heals the ally', () => {
    const { fight, sam, eomer } = loyal();
    const events = stepTo(fight, 17);
    expect([sam.hex, eomer.hex]).toEqual([at(3, 3), at(4, 2)]);
    events.push(...stepTo(fight, 25));
    expect(displacesOf(events)).toEqual([
      displace(13, sam, sam, 'swap', [at(4, 2), at(3, 3)], 18),
      displace(13, eomer, sam, 'swap', [at(4, 3), at(4, 2)], 18),
    ]);
    expect(ofType(events, 'heal').map((e) => [e.tick, e.source, e.target, e.amount])).toEqual([[13, sam.id, eomer.id, 160]]);
    const tick13 = events.filter((e) => e.tick === 13).map((e) => e.type as string);
    expect(tick13.lastIndexOf('displace')).toBeLessThan(tick13.indexOf('heal'));
    expect(actions(events, sam).filter(([tick]) => tick > 1)[0]![0]).toBe(21);
  });

  it('frees both claims when Sam is interrupted', () => {
    const { fight, sam, eomer, balin, haldir } = loyal({ mStunnedUntil: 8 });
    const events = stepTo(fight, 7);
    fight.applyStatus(haldir.id, sam.id, { kind: 'stun', seconds: 1 });
    events.push(...stepTo(fight, 20));
    expect(ofType(fight.events, 'interrupt')).toMatchObject([{ unit: sam.id, castTick: 1 }]);
    expect(moves(events, balin)[0]).toEqual([8, at(3, 3)]);
    expect(displacesOf(events)).toEqual([]);
    expect(eomer.hex).toEqual(at(4, 3));
  });

  it('frees both claims when Sam dies in his wind-up', () => {
    const { fight, sam, eomer, balin } = loyal({ mStunnedUntil: 10, eomer: 'stays', haldirFree: true });
    Object.assign(sam, { health: 1 });
    fight.applyStatus(eomer.id, eomer.id, { kind: 'untargetable', seconds: 0.5 });
    const events = stepTo(fight, 20);
    expect(ofType(events, 'death')).toMatchObject([{ tick: 9, unit: sam.id }]);
    expect(moves(events, balin)[0]).toEqual([10, at(4, 2)]);
    expect(displacesOf(events)).toEqual([]);
    expect(eomer.hex).toEqual(at(3, 3));
  });

  it('leaves Sam where he is if the ally dies before the release, the claims lapsing and his ready tick as the cast worked it out', () => {
    const { fight, sam, eomer, balin } = loyal({ mStunnedUntil: 14, eomer: 'stays', haldirFree: true });
    Object.assign(eomer, { health: 1 });
    const events = stepTo(fight, 20);
    expect(sam.hex).toEqual(at(4, 2));
    events.push(...stepTo(fight, 25));
    expect(ofType(events, 'death')).toMatchObject([{ tick: 9, unit: eomer.id }]);
    expect(displacesOf(events)).toEqual([]);
    expect(ofType(events, 'heal').filter((e) => e.source === sam.id)).toEqual([]);
    expect(actions(events, sam).filter(([tick]) => tick > 1)[0]![0]).toBe(21);
    expect(moves(events, balin)[0]).toEqual([14, at(3, 3)]);
  });

  it('heals a Large ally where it stands, moving nobody, the caster’s part ending at the release', () => {
    const fight = new Fight(input([placed('sam', 3, 3), placed('treebeard', 2, 3)], [b('gimli', 3, 4)]));
    const [sam, treebeard] = [unitOf(fight, 'sam', 'A'), unitOf(fight, 'treebeard', 'A')];
    for (const unit of fight.state.units) if (unit !== sam) stunUntil(fight, unit, 400);
    healthPct(treebeard, 50);
    fill(sam);
    const events = stepTo(fight, 16);
    expect(castsOf(events)).toMatchObject([{ tick: 1, unit: sam.id, releaseTick: 13, readyTick: 16 }]);
    expect(castsOf(events)[0]!.aims[0]!.units).toEqual([{ unit: treebeard.id, landTick: 13 }]);
    expect(displacesOf(events)).toEqual([]);
    expect(ofType(events, 'heal').map((e) => [e.tick, e.target, e.amount])).toEqual([[13, treebeard.id, 160]]);
    expect([sam.hex, treebeard.hex]).toEqual([at(3, 3), at(2, 3)]);
  });

  it('does nothing with no ally within 2, the caster’s part ending at the release', () => {
    const fight = new Fight(input([placed('sam', 3, 3), placed('legolas', 0, 0)], [b('gimli', 3, 4)]));
    const sam = unitOf(fight, 'sam', 'A');
    for (const unit of fight.state.units) if (unit !== sam) stunUntil(fight, unit, 400);
    healthPct(unitOf(fight, 'legolas', 'A'), 10);
    fill(sam);
    const events = stepTo(fight, 16);
    expect(castsOf(events)).toMatchObject([{ tick: 1, unit: sam.id, releaseTick: 13, readyTick: 16 }]);
    expect(castsOf(events)[0]!.aims[0]!.units).toEqual([]);
    expect(displacesOf(events)).toEqual([]);
    expect(ofType(events, 'heal')).toEqual([]);
  });

  it('skips an ally whose hex another Sam has claimed or holds for its own swap', () => {
    const fight = new Fight(input([placed('sam', 2, 1), placed('haldir', 3, 1), placed('sam', 4, 1), placed('eomer', 4, 2)], [b('gimli', 3, 7)]));
    const [first, second] = [on(fight, 'A', 2, 1), on(fight, 'A', 4, 1)];
    const [haldir, eomer] = [unitOf(fight, 'haldir', 'A'), unitOf(fight, 'eomer', 'A')];
    for (const unit of [haldir, eomer, unitOf(fight, 'gimli', 'B')]) stunUntil(fight, unit, 400);
    healthPct(first, 10);
    healthPct(haldir, 20);
    healthPct(eomer, 50);
    stunUntil(fight, second, 2);
    fill(first);
    fill(second);
    const events = stepTo(fight, 2);
    expect(castsOf(events).map((e) => [e.tick, e.unit, e.aims[0]!.units])).toEqual([
      [1, first.id, [{ unit: haldir.id, landTick: 13 }]],
      [2, second.id, [{ unit: eomer.id, landTick: 14 }]],
    ]);
  });
});

describe('throw: Treebeard’s Hoom, hom! (sim-spec 10.4 and 10.6, Throws)', () => {
  const AREA = [at(5, 4), at(6, 4), at(4, 5), at(5, 5), at(6, 5), at(5, 6), at(6, 6)];

  function hoomHom(target: PlacedUnit = b('gimli', 3, 4), prepare?: (fight: Fight, target: UnitState) => void) {
    const fight = new Fight(input([placed('treebeard', 3, 3)], [target, b('beregond', 2, 4), b('haldir', 6, 6), b('eomer', 6, 7)]));
    const treebeard = unitOf(fight, 'treebeard', 'A');
    const thrown = on(fight, 'B', 3, 4);
    for (const unit of fight.state.units) if (unit !== treebeard) stunUntil(fight, unit, unit === thrown ? 16 : 400);
    fill(treebeard);
    prepare?.(fight, thrown);
    const events = stepTo(fight, 17);
    stunUntil(fight, treebeard, 400);
    events.push(...stepTo(fight, 39));
    return { fight, treebeard, thrown, haldir: unitOf(fight, 'haldir', 'B'), events };
  }

  it('chooses and claims the landing hex at the cast, with a `throw` aim on the target and the area round the landing hex', () => {
    const { treebeard, thrown, events } = hoomHom();
    const cast = castsOf(events)[0]!;
    expect(cast).toMatchObject({ tick: 1, unit: treebeard.id, ability: 'Hoom, hom!', releaseTick: 16, readyTick: 19 });
    expect(cast.aims).toEqual([
      { step: 0, select: 'target', side: 'enemy', delivery: 'throw', units: [{ unit: thrown.id, landTick: 39 }], hexes: [], hits: 1, hitGap: 0, centre: null },
      { step: 1, select: 'area', side: 'enemy', delivery: 'lob', units: [], hexes: AREA.map((hex) => ({ hex, landTick: 39 })), hits: 1, hitGap: 0, centre: at(5, 5) },
    ]);
  });

  it('lifts the target at the release onto the landing hex, busy until the lob lands with it, and strikes it and its neighbours there once', () => {
    const { treebeard, thrown, haldir, events } = hoomHom();
    expect(displacesOf(events)).toEqual([displace(16, thrown, treebeard, 'throw', [at(3, 4), at(5, 5)], 39)]);
    expect(abilityHits(events, treebeard)).toEqual([
      [39, thrown.id, 286],
      [39, haldir.id, 348],
    ]);
    expect(ofType(events, 'move').filter((e) => e.unit === thrown.id).map((e) => [e.tick, e.from])).toEqual([[39, at(5, 5)]]);
    expect(actions(events, thrown)).toEqual([[39, 'move']]);
  });

  it('doesn’t lift a Large target: the boulder lands on the same area', () => {
    const { treebeard, thrown, haldir, events } = hoomHom(b('sauron', 3, 4));
    expect(thrown.unitId).toBe('sauron');
    expect(castsOf(events)[0]!.aims[1]!.centre).toEqual(at(5, 5));
    expect(displacesOf(events)).toEqual([]);
    expect(thrown.hex).toEqual(at(3, 4));
    expect(abilityHits(events, treebeard)).toEqual([[39, haldir.id, 348]]);
  });

  it('doesn’t lift a target that has become untargetable by the release: the boulder lands on the same area', () => {
    const { treebeard, thrown, haldir, events } = hoomHom(b('gimli', 3, 4), (fight, gimli) => {
      stepTo(fight, 10);
      fight.applyStatus(gimli.id, gimli.id, { kind: 'untargetable', seconds: 1 });
    });
    expect(displacesOf(events)).toEqual([]);
    expect(thrown.hex).toEqual(at(3, 4));
    expect(abilityHits(events, treebeard)).toEqual([[39, haldir.id, 348]]);
  });

  it('never lands the unit on its own hex or the caster’s', () => {
    const fight = new Fight(input([placed('treebeard', 2, 3)], [b('gimli', 3, 4), b('beregond', 4, 4)]));
    const [treebeard, gimli] = [unitOf(fight, 'treebeard', 'A'), unitOf(fight, 'gimli', 'B')];
    for (const unit of fight.state.units) if (unit !== treebeard) stunUntil(fight, unit, 400);
    fill(treebeard);
    const events = stepTo(fight, 16);
    expect(castsOf(events)[0]!.aims[1]!.centre).toEqual(at(3, 3));
    expect(displacesOf(events)).toEqual([displace(16, gimli, treebeard, 'throw', [at(3, 4), at(3, 3)], 39)]);
  });

  function twoThrows(secondCasts: number, prepare: (fight: Fight, first: UnitState) => void, extra: readonly PlacedUnit[] = []) {
    const fight = new Fight(
      input([placed('treebeard', 3, 3), placed('treebeard', 1, 3)], [b('gimli', 3, 4), b('beregond', 2, 4), b('haldir', 6, 6), b('eomer', 6, 7), ...extra]),
    );
    const [first, second] = [on(fight, 'A', 3, 3), on(fight, 'A', 1, 3)];
    for (const id of ['gimli', 'beregond', 'haldir', 'eomer'] as const) stunUntil(fight, unitOf(fight, id, 'B'), 400);
    stunUntil(fight, second, secondCasts);
    fill(first);
    fill(second);
    prepare(fight, first);
    const events = stepTo(fight, secondCasts);
    const centreOf = (unit: UnitState) => castsOf(events).find((e) => e.unit === unit.id)?.aims[1]!.centre;
    return { fight, first, second, events, centreOf };
  }

  it('keeps its claimed landing hex from another throw', () => {
    const { first, second, centreOf } = twoThrows(2, () => undefined);
    expect(centreOf(first)).toEqual(at(5, 5));
    expect(centreOf(second)).toEqual(at(6, 5));
  });

  it('frees its landing hex when Treebeard is interrupted in his wind-up', () => {
    const { fight, first, second, centreOf } = twoThrows(2, (fight, first) => {
      stepTo(fight, 1);
      fight.applyStatus(unitOf(fight, 'gimli', 'B').id, first.id, { kind: 'stun', seconds: 1 });
    });
    expect(ofType(fight.events, 'interrupt')).toMatchObject([{ unit: first.id, castTick: 1 }]);
    expect(centreOf(second)).toEqual(at(5, 5));
  });

  it('frees its landing hex when Treebeard dies in his wind-up', () => {
    const { first, second, events, centreOf } = twoThrows(
      12,
      (_, treebeard) => {
        Object.assign(treebeard, { health: 1 });
      },
      [b('legolas', 1, 7)],
    );
    expect(ofType(events, 'death')).toMatchObject([{ tick: 11, unit: first.id }]);
    expect(centreOf(second)).toEqual(at(5, 5));
  });
});

describe('a displacement in a wind-up (sim-spec 10.6, Displacement)', () => {
  function sneakSwept(interruptOn?: number) {
    const fight = new Fight(input([placed('sauron', 3, 3), placed('haldir', 4, 1)], [b('grishnakh', 4, 4)]));
    const [sauron, haldir, grishnakh] = [unitOf(fight, 'sauron', 'A'), unitOf(fight, 'haldir', 'A'), unitOf(fight, 'grishnakh', 'B')];
    stunUntil(fight, haldir, 400);
    stunUntil(fight, grishnakh, 10);
    fill(sauron);
    fill(grishnakh);
    const events = stepTo(fight, 17);
    stunUntil(fight, sauron, 400);
    if (interruptOn !== undefined) {
      events.push(...stepTo(fight, interruptOn));
      fight.applyStatus(sauron.id, grishnakh.id, { kind: 'stun', seconds: 0.1 });
    }
    return { fight, sauron, haldir, grishnakh, events };
  }

  it('interrupts nothing: the cast goes off as it was worked out, its dash setting off from the new hex for its claimed destination', () => {
    const { fight, sauron, haldir, grishnakh, events } = sneakSwept();
    const cast = castsOf(events).find((e) => e.unit === grishnakh.id)!;
    expect(cast).toMatchObject({ tick: 10, releaseTick: 21, readyTick: 34 });
    expect(cast.aims[0]!.units).toEqual([{ unit: haldir.id, landTick: 31 }]);
    expect(dashesOf(events)).toEqual([{ type: 'dash', tick: 10, unit: grishnakh.id, from: at(4, 4), to: at(5, 2), departTick: 21, arriveTick: 31, kind: 'ability' }]);
    expect(displacesOf(events)).toEqual([displace(16, grishnakh, sauron, 'knockback', [at(4, 4), at(4, 5), at(5, 6)], 26)]);
    events.push(...stepTo(fight, 20));
    expect(grishnakh.hex).toEqual(at(5, 6));
    events.push(...stepTo(fight, 21));
    expect(grishnakh.hex).toEqual(at(5, 2));
    events.push(...stepTo(fight, 40));
    expect(ofType(events, 'interrupt')).toEqual([]);
    expect(abilityHits(events, grishnakh)).toEqual([[31, haldir.id, 209]]);
    expect(actions(events, grishnakh).filter(([tick]) => tick > 10)[0]![0]).toBe(34);
  });

  it('keeps a caster displaced and then interrupted busy until its displacement arrives', () => {
    const { fight, grishnakh, events } = sneakSwept(18);
    expect(ofType(fight.events, 'interrupt')).toMatchObject([{ unit: grishnakh.id, castTick: 10 }]);
    events.push(...stepTo(fight, 21));
    expect(grishnakh.hex).toEqual(at(5, 6));
    events.push(...stepTo(fight, 31));
    expect(actions(events, grishnakh).filter(([tick]) => tick > 10)[0]).toEqual([26, 'cast']);
    expect(abilityHits(events, grishnakh).filter(([tick]) => tick === 31)).toEqual([]);
  });
});

describe('lowestHealthPctAllyWithin (sim-spec 10.3)', () => {
  let slot = 0;
  function unit(team: Team, col: number, row: number, health: number, maxHealth = 500) {
    return { team, hex: at(col, row), slot: slot++, origin: 'dwarf' as const, health, stats: { maxHealth } };
  }
  function pick(radius: number, self: boolean, caster: AbilityUnit, allies: AbilityUnit[]): readonly AbilityUnit[] {
    const ctx: SelectionContext<AbilityUnit> = { caster, allies: [caster, ...allies], enemies: [], target: () => null };
    return select({ kind: 'lowestHealthPctAllyWithin', radius, self } as unknown as Selector, ctx).units;
  }

  it('picks the ally with the lowest Health % within the radius, the caster only with `self`', () => {
    const caster = unit('A', 3, 3, 100);
    const near = unit('A', 2, 3, 250);
    const two = unit('A', 1, 3, 200);
    const far = unit('A', 0, 0, 50);
    expect(pick(2, false, caster, [far, near, two])).toEqual([two]);
    expect(pick(1, false, caster, [far, near, two])).toEqual([near]);
    expect(pick(2, true, caster, [far, near, two])).toEqual([caster]);
    expect(pick(1, false, caster, [far])).toEqual([]);
  });

  it('compares Health % exactly, and breaks ties by distance from the caster, then the section 5 order in its perspective', () => {
    const caster = unit('A', 3, 3, 500);
    expect(pick(2, false, caster, [unit('A', 2, 3, 100, 300), unit('A', 4, 3, 33, 100)])).toMatchObject([{ hex: at(4, 3) }]);
    expect(pick(2, false, caster, [unit('A', 1, 3, 250), unit('A', 2, 3, 250)])).toMatchObject([{ hex: at(2, 3) }]);
    expect(pick(2, false, caster, [unit('A', 2, 3, 250), unit('A', 3, 2, 250)])).toMatchObject([{ hex: at(3, 2) }]);
    const casterB = { ...unit('B', 3, 3, 500), hex: mirror(at(3, 3)) };
    const left = { ...unit('B', 2, 3, 250), hex: mirror(at(2, 3)) };
    const back = { ...unit('B', 3, 2, 250), hex: mirror(at(3, 2)) };
    expect(pick(2, false, casterB, [left, back])).toEqual([back]);
  });
});

describe('determinism', () => {
  it('gives the same event log for the same input with all seven changed units', () => {
    const fight = input(
      [placed('sam', 2, 3), placed('boromir', 3, 3), placed('theoden', 4, 3), placed('grishnakh', 1, 1), placed('ringwraith', 5, 1), placed('treebeard', 2, 0), placed('sauron', 4, 0)],
      [placed('gimli', 2, 3), placed('dain', 3, 3), placed('merry', 4, 3), placed('pippin', 1, 1), placed('haldir', 3, 0), placed('gandalf', 5, 0)],
      11,
    );
    const first = simulateCombat(fight);
    expect(hashEvents(simulateCombat(fight).events)).toBe(hashEvents(first.events));
  });
});
