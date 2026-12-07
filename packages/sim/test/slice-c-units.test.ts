// Roster slice C's units and abilities as data (docs/design.md sections 4 and 5; docs/sim-spec.md
// sections 7.1, 10.3 and 10.5), Glóin's Cleaving blow, Bandobras's Bullroarer and Alatar's Blue fire,
// from section 15's roster slice C tests. Grace and Arwen's Evenstar are in grace.test.ts.
//
// Written from the spec before the build: the new ids are read through casts so that this file
// compiles before the data has them.
//
// Boards are given in board coordinates: `b` places a team B unit by its board hex (sim-spec 5). Axial
// coordinates in comments are (q, r), with q = col − (row − (row & 1)) / 2.

import { describe, expect, it } from 'vitest';
import { Fight, type PlacedUnit, type UnitState } from '../src/combat/combat.js';
import type { CombatEvent } from '../src/combat/events.js';
import type { ItemId } from '../src/data/items.js';
import { UNIT_NAMES } from '../src/data/names.js';
import { TRAITS } from '../src/data/traits.js';
import { UNIT_ORDER, UNITS, type UnitId } from '../src/data/units.js';
import { fromOffset, type Hex } from '../src/hex.js';
import type { Star, Team } from '../src/types.js';
import { castsOf, displacesOf, input, ofType, placed, shrugEventsOf, stepTo } from './helpers.js';

const a = (unitId: string, col: number, row: number, items: readonly ItemId[] = [], star: Star = 1): PlacedUnit => placed(unitId as UnitId, col, row, star, items);
const b = (unitId: string, col: number, row: number, items: readonly ItemId[] = [], star: Star = 1): PlacedUnit => placed(unitId as UnitId, 6 - col, 7 - row, star, items);

/** A hex by its board (col, row). */
const at = (col: number, row: number): Hex => fromOffset({ col, row });

/** A unit's definition, looked up by a string id. */
interface Def {
  readonly cost: number;
  readonly origin: string;
  readonly classes: readonly string[];
  readonly template: string;
  readonly range?: number;
  readonly large?: boolean;
  readonly ability: { readonly name: string; readonly windupSeconds: number; readonly delivery: string; readonly steps: readonly unknown[] };
}
const units = UNITS as unknown as Readonly<Record<string, Def | undefined>>;
const def = (id: string): Def => units[id]!;
const names = UNIT_NAMES as unknown as Readonly<Record<string, { readonly name: string; readonly ability: string } | undefined>>;

function unitOf(fight: Fight, unitId: string, team: Team): UnitState {
  return fight.state.units.find((u) => u.unitId === unitId && u.team === team)!;
}

/** The unit of `team` standing on board hex (col, row). */
function on(fight: Fight, team: Team, col: number, row: number): UnitState {
  const hex = at(col, row);
  return fight.state.units.find((u) => u.team === team && u.hex.q === hex.q && u.hex.r === hex.r)!;
}

function stunUntil(fight: Fight, unit: UnitState, tick: number): void {
  fight.applyStatus(unit.id, unit.id, { kind: 'stun', seconds: (tick - fight.tick) / 30 });
}

function fill(unit: UnitState): void {
  Object.assign(unit, { mana: unit.base.maxMana });
}

/** `caster` on team A with full mana against `B`; every other unit stunned until 400. */
function casting(casterId: string, A: readonly PlacedUnit[], B: readonly PlacedUnit[]) {
  const fight = new Fight(input(A, B));
  const caster = unitOf(fight, casterId, 'A');
  for (const unit of fight.state.units) if (unit !== caster) stunUntil(fight, unit, 400);
  fill(caster);
  return { fight, caster };
}

/** [tick, target, amount] of the ability damage a unit dealt. */
function abilityHits(events: readonly CombatEvent[], source: UnitState): [number, number, number][] {
  return ofType(events, 'damage').flatMap((e) => (e.source === source.id && e.kind === 'ability' ? [[e.tick, e.target, e.amount]] : []));
}

describe('the roster (design 5, sim-spec 7.1)', () => {
  it('ends with the four new ids, in order, before roster slice D’s Shelob, and names them', () => {
    expect((UNIT_ORDER as readonly string[]).slice(-5, -1)).toEqual(['gloin', 'bandobras', 'arwen', 'alatar']);
    expect(['gloin', 'bandobras', 'arwen', 'alatar'].map((id) => [names[id]?.name, names[id]?.ability])).toEqual([
      ['Glóin', 'Cleaving blow'],
      ['Bandobras', 'Bullroarer'],
      ['Arwen', 'Evenstar'],
      ['Alatar', 'Blue fire'],
    ]);
  });

  it.each([
    // [id, cost, origin, classes, template, Range]
    ['gloin', 1, 'dwarf', ['captain'], 'bruiser', 1],
    ['bandobras', 2, 'hobbit', ['rider'], 'bruiser', 1],
    ['arwen', 3, 'elf', ['rider', 'sage'], 'fighter', 1],
    ['alatar', 3, 'istari', ['sorcerer'], 'caster', 4],
  ] as const)('%s: cost %i, %s, %j, %s template, Range %i, not Large', (id, cost, origin, classes, template, range) => {
    const unit = def(id);
    expect({ cost: unit.cost, origin: unit.origin, classes: [...unit.classes].sort(), template: unit.template, large: unit.large ?? false }).toEqual({
      cost,
      origin,
      classes: [...classes].sort(),
      template,
      large: false,
    });
    // Range: the unit's own, or else its template's (sim-spec 7.3).
    const fight = new Fight(input([a(id, 3, 0)], [b('gimli', 3, 7)]));
    expect(unitOf(fight, id, 'A').base.range).toBe(range);
  });

  it.each([
    // sim-spec 7.3: Health and Attack Damage × (1 + 0.15 × (cost − 1)), Armor and Magic Resist + 5 × (cost − 1).
    // Glóin, Bruiser at cost 1: 700, 55, 30.
    ['gloin', 700, 55, 30, 10, 80],
    // Bandobras, Bruiser at cost 2: 700 × 1.15 = 805, 55 × 1.15 = 63.25 → 63, 35.
    ['bandobras', 805, 63, 35, 10, 80],
    // Arwen, Fighter at cost 3: 600 × 1.3 = 780, 55 × 1.3 = 71.5 → 72, 40.
    ['arwen', 780, 72, 40, 0, 60],
    // Alatar, Caster at cost 3: 450 × 1.3 = 585, 35 × 1.3 = 45.5 → 46, 25.
    ['alatar', 585, 46, 25, 20, 70],
  ] as const)('%s at 1★: %i Health, %i Attack Damage, %i Armor and Magic Resist, mana %i / %i', (id, health, attackDamage, resist, startMana, maxMana) => {
    const fight = new Fight(input([a(id, 3, 0)], [b('gimli', 3, 7)]));
    const base = unitOf(fight, id, 'A').base;
    expect([base.maxHealth, base.attackDamage, base.armor, base.magicResist, base.startMana, base.maxMana]).toEqual([health, attackDamage, resist, resist, startMana, maxMana]);
  });

  // With roster slice D's Shelob, a 5-cost, since (slice-d-units.test.ts).
  it('counts 45 units, 9 at every cost', () => {
    const all = Object.values(units) as Def[];
    expect(all).toHaveLength(45);
    expect(UNIT_ORDER).toHaveLength(45);
    expect([1, 2, 3, 4, 5].map((cost) => all.filter((u) => u.cost === cost).length)).toEqual([9, 9, 9, 9, 9]);
  });

  it.each([
    ['hobbit', 7],
    ['elf', 5],
    ['dwarf', 4],
    ['istari', 3],
    ['rider', 8],
    ['captain', 10],
    ['sorcerer', 8],
    ['sage', 7],
  ] as const)('has %s with %i units', (trait, count) => {
    const all = Object.values(units) as Def[];
    expect(all.filter((u) => u.origin === trait || u.classes.includes(trait)).length).toBe(count);
  });

  it('keeps the traits’ breakpoints, Istari’s at 2 alone, and Treebeard, Sauron, the Olog-hai and, since roster slice D, Shelob as its Large units', () => {
    // design 4: "Their effects don't change; Istari keeps its one breakpoint, 2."
    expect(TRAITS.istari.breakpoints).toEqual([2]);
    expect(TRAITS.hobbit.breakpoints).toEqual([2, 4, 6]);
    expect(TRAITS.elf.breakpoints).toEqual([2, 4]);
    expect(TRAITS.dwarf.breakpoints).toEqual([2, 3]);
    expect(Object.keys(units).filter((id) => def(id).large).sort()).toEqual(['olog-hai', 'sauron', 'shelob', 'treebeard']);
  });
});

describe('the new abilities as data (sim-spec 10.3 and 10.5)', () => {
  it('Glóin’s Cleaving blow: `target`, 0.9 D true; 0.4 s strike', () => {
    expect(def('gloin').ability).toMatchObject({ name: 'Cleaving blow', windupSeconds: 0.4, delivery: 'strike' });
    expect(def('gloin').ability.steps).toEqual([{ select: { kind: 'target' }, effects: [{ kind: 'damage', pct: 90, type: 'true' }] }]);
  });

  it('Bandobras’s Bullroarer: `target`, 1.2 D physical, knockback 2; 0.4 s strike', () => {
    expect(def('bandobras').ability).toMatchObject({ name: 'Bullroarer', windupSeconds: 0.4, delivery: 'strike' });
    expect(def('bandobras').ability.steps).toEqual([
      { select: { kind: 'target' }, effects: [{ kind: 'damage', pct: 120, type: 'physical' }, { kind: 'knockback', hexes: 2 }] },
    ]);
  });

  it('Arwen’s Evenstar: `lowestHealthPctAllyWithin(2)` with self, Grace 1.0 H for 5 s; 0.5 s strike', () => {
    expect(def('arwen').ability).toMatchObject({ name: 'Evenstar', windupSeconds: 0.5, delivery: 'strike' });
    expect(def('arwen').ability.steps).toEqual([
      { select: { kind: 'lowestHealthPctAllyWithin', radius: 2, self: true }, effects: [{ kind: 'grace', pct: 100, seconds: 5 }] },
    ]);
  });

  it('Alatar’s Blue fire: `bounce(4, 2)`, 0.6 D magic each; 0.5 s projectile', () => {
    expect(def('alatar').ability).toMatchObject({ name: 'Blue fire', windupSeconds: 0.5, delivery: 'projectile' });
    expect(def('alatar').ability.steps).toEqual([{ select: { kind: 'bounce', count: 4, jump: 2 }, effects: [{ kind: 'damage', pct: 60, type: 'magic' }] }]);
  });
});

describe('Glóin’s Cleaving blow (sim-spec 9.1 and 10.5)', () => {
  it.each([
    // 0.9 D at cost 1: 180 at 1★, 270 at 2★ (star factor 1.5), true damage, which Gimli's Armor and
    // Magic Resist of 40 + 20 (a Mail and a Cloak) don't reduce.
    [1, 180],
    [2, 270],
  ] as const)('strikes the target at the release for 0.9 D true damage, unreduced: %i★, %i', (star, amount) => {
    // Glóin on (3, 3) casts on 1, releasing on 1 + 12 = 13; Gimli on board (3, 4), next to him.
    const { fight, caster: gloin } = casting('gloin', [a('gloin', 3, 3, [], star)], [b('gimli', 3, 4, ['mail', 'cloak'])]);
    const gimli = unitOf(fight, 'gimli', 'B');
    expect([gimli.stats.armor, gimli.stats.magicResist]).toEqual([60, 60]);
    const events = stepTo(fight, 13);
    expect(castsOf(events)).toMatchObject([{ tick: 1, unit: gloin.id, ability: 'Cleaving blow', releaseTick: 13, readyTick: 16 }]);
    expect(ofType(events, 'damage')).toEqual([
      { type: 'damage', tick: 13, source: gloin.id, target: gimli.id, amount, absorbed: 0, damageType: 'true', crit: false, kind: 'ability', savedBy: null, poison: false },
    ]);
  });
});

describe('Bandobras’s Bullroarer (sim-spec 10.4, Knockback, and 10.5)', () => {
  // Bandobras on (3, 3), axial (2, 3), casts on 1 and releases on 13. The target on board (3, 4), axial
  // (1, 4), next to him. 1.2 D at cost 2 = 1.2 × 200 × 1.25 = 300 physical.
  // Knockback from O = (2, 3) through H = (1, 4): v = (−1, +1). Scores (displacement.test.ts's): d0
  // 2v.q + v.r = −1, d1 v.q − v.r = −2, d2 −v.q − 2v.r = −1, d3 −2v.q − v.r = 1, d4 v.r − v.q = 2, d5
  // v.q + 2v.r = 1: d4, (−1, +1). Path (0, 5) = board (2, 5), then (−1, 6) = board (2, 6). Each hex is
  // 5 ticks (sim-spec 10.6, Displacement).
  const bullroarer = (target: PlacedUnit, more: readonly PlacedUnit[] = []) => {
    const { fight, caster: bandobras } = casting('bandobras', [a('bandobras', 3, 3)], [target, ...more]);
    const victim = on(fight, 'B', 3, 4);
    const events = stepTo(fight, 13);
    return { fight, bandobras, victim, events };
  };

  it('strikes for 1.2 D physical, then knocks the target back 2 hexes straight away from him', () => {
    // Gimli (Armor 40): 300 × 100 / 140 = 214.29 → 214. Arrives on 13 + 10 = 23.
    const { bandobras, victim: gimli, events } = bullroarer(b('gimli', 3, 4));
    expect(castsOf(events)).toMatchObject([{ tick: 1, unit: bandobras.id, ability: 'Bullroarer', releaseTick: 13, readyTick: 16 }]);
    expect(events.filter((e) => e.tick === 13 && (e.type === 'damage' || (e.type as string) === 'displace'))).toEqual([
      { type: 'damage', tick: 13, source: bandobras.id, target: gimli.id, amount: 214, absorbed: 0, damageType: 'physical', crit: false, kind: 'ability', savedBy: null, poison: false },
      { type: 'displace', tick: 13, unit: gimli.id, source: bandobras.id, kind: 'knockback', path: [at(3, 4), at(2, 5), at(2, 6)], departTick: 13, arriveTick: 23 },
    ]);
    expect(gimli.hex).toEqual(at(2, 6));
  });

  it('knocks it back 1 hex with the second taken', () => {
    // Haldir on board (2, 6), 3 from Bandobras, blocks the second hex: 1 hex, arriving on 18.
    const { bandobras, victim: gimli, events } = bullroarer(b('gimli', 3, 4), [b('haldir', 2, 6)]);
    expect(displacesOf(events)).toEqual([
      { type: 'displace', tick: 13, unit: gimli.id, source: bandobras.id, kind: 'knockback', path: [at(3, 4), at(2, 5)], departTick: 13, arriveTick: 18 },
    ]);
  });

  it('moves no one with the first taken, and the blow lands', () => {
    // Haldir on board (2, 5), 2 from Bandobras, blocks the first hex.
    const { bandobras, victim: gimli, events } = bullroarer(b('gimli', 3, 4), [b('haldir', 2, 5)]);
    expect(displacesOf(events)).toEqual([]);
    expect(abilityHits(events, bandobras)).toEqual([[13, gimli.id, 214]]);
    expect(gimli.hex).toEqual(at(3, 4));
  });

  it('doesn’t move a Large unit, and the blow lands', () => {
    const { bandobras, victim: treebeard, events } = bullroarer(b('treebeard', 3, 4));
    expect(treebeard.unitId).toBe('treebeard');
    expect(displacesOf(events)).toEqual([]);
    expect(abilityHits(events, bandobras).map(([tick, target]) => [tick, target])).toEqual([[13, treebeard.id]]);
    expect(treebeard.hex).toEqual(at(3, 4));
  });

  it('is shrugged off by a Hobbit with a shrug left, and the blow lands', () => {
    // Sam and Pippin: Hobbit 2, one shrug each (design 4). Sam on board (3, 4) shrugs the knockback.
    const { bandobras, victim: sam, events } = bullroarer(b('sam', 3, 4), [b('pippin', 0, 7)]);
    expect(sam.unitId).toBe('sam');
    expect(shrugEventsOf(events)).toEqual([{ type: 'shrug', tick: 13, unit: sam.id, source: bandobras.id, status: 'knockback', left: 0 }]);
    expect(displacesOf(events)).toEqual([]);
    expect(abilityHits(events, bandobras).map(([tick, target]) => [tick, target])).toEqual([[13, sam.id]]);
    expect(sam.hex).toEqual(at(3, 4));
  });
});

describe('Alatar’s Blue fire (sim-spec 10.4, Bounce, 10.5 and 10.6, Deliveries)', () => {
  // Alatar (cost 3 Caster, Range 4) on (3, 0), axial (3, 0), casts on 1 and releases on 1 + 15 = 16.
  // 0.6 D at cost 3 = 0.6 × 200 × 1.5 = 180 magic: on a Haldir (Magic Resist 15) 180 × 100 / 115 =
  // 156.52 → 157. Hop k lands at 16 + ceil((d₀ + … + d_k) × 30 / 12).

  it('bounces to 4 enemies, each the nearest not yet hit within 2 of the last, landing at the distances added up', () => {
    // Haldirs on board (3, 4), (3, 5), (3, 6), (3, 7) and (4, 7): axial (1, 4), (1, 5), (0, 6), (0, 7)
    // and (1, 7). The target is the nearest, (1, 4), 4 away. Then (1, 5), 1 on (the others not yet hit:
    // (0, 6) 2, (0, 7) 3, (1, 7) 3); then (0, 6), 1 on ((0, 7) 2, (1, 7) 2); then (0, 7), 1 on ((1, 7)
    // 2). (1, 7), 1 from it, would be a fifth. Distances 4, 5, 6, 7: 16 + 10, 16 + 13, 16 + 15, 16 + 18.
    const { fight, caster: alatar } = casting('alatar', [a('alatar', 3, 0)], [b('haldir', 3, 4), b('haldir', 3, 5), b('haldir', 3, 6), b('haldir', 3, 7), b('haldir', 4, 7)]);
    const chain = [on(fight, 'B', 3, 4), on(fight, 'B', 3, 5), on(fight, 'B', 3, 6), on(fight, 'B', 3, 7)];
    const fifth = on(fight, 'B', 4, 7);
    const events = stepTo(fight, 40);
    const cast = castsOf(events)[0]!;
    expect(cast).toMatchObject({ tick: 1, unit: alatar.id, ability: 'Blue fire', releaseTick: 16, readyTick: 19 });
    expect(cast.aims).toEqual([
      {
        step: 0,
        select: 'bounce',
        side: 'enemy',
        delivery: 'projectile',
        units: [26, 29, 31, 34].map((landTick, i) => ({ unit: chain[i]!.id, landTick })),
        hexes: [],
        hits: 1,
        hitGap: 0,
        centre: null,
      },
    ]);
    expect(abilityHits(events, alatar)).toEqual([26, 29, 31, 34].map((tick, i) => [tick, chain[i]!.id, 157]));
    expect(ofType(events, 'damage').filter((e) => e.target === fifth.id)).toEqual([]);
    // His basic attacks from 19 on are physical; the bolt's hits are magic.
    expect(ofType(events, 'damage').filter((e) => e.source === alatar.id && e.kind === 'ability').every((e) => e.damageType === 'magic')).toBe(true);
  });

  it('stops when no enemy not yet hit is within 2 of the last', () => {
    // Haldirs on board (3, 4), (3, 6) and (6, 4): axial (1, 4), (0, 6) and (4, 4). The target (1, 4) is 4
    // away (the third is 5); (0, 6) is 2 from it, (4, 4) 3; from (0, 6), (4, 4) is 4. Two hops: 4 and 6,
    // landing on 16 + 10 = 26 and 16 + 15 = 31.
    const { fight, caster: alatar } = casting('alatar', [a('alatar', 3, 0)], [b('haldir', 3, 4), b('haldir', 3, 6), b('haldir', 6, 4)]);
    const events = stepTo(fight, 40);
    expect(abilityHits(events, alatar)).toEqual([
      [26, on(fight, 'B', 3, 4).id, 157],
      [31, on(fight, 'B', 3, 6).id, 157],
    ]);
  });

  it('gives growing power to every living Istari ally as it goes off', () => {
    // Alatar and Gandalf: Istari 2, +12 Ability Power each at the release (sim-spec 12.3).
    const { fight, caster: alatar } = casting('alatar', [a('alatar', 3, 0), a('gandalf', 0, 0)], [b('haldir', 3, 4)]);
    const gandalf = unitOf(fight, 'gandalf', 'A');
    const events = stepTo(fight, 16);
    const stacks = ofType(events, 'status').filter((e) => e.trait === 'istari');
    expect(stacks.map((e) => e.target).sort()).toEqual([alatar.id, gandalf.id].sort());
    for (const e of stacks) expect(e).toMatchObject({ tick: 16, status: 'buff', stat: 'abilityPower', value: 12, expiresTick: null });
  });
});
