// Slice A2's displacements: knockback, swap and throw (docs/design.md section 7, Control effects;
// docs/sim-spec.md sections 2, 10.3, 10.4, 10.6 and 14), with the `lowestHealthPctAllyWithin`
// selector, and the "Control effects, displacement and execute" tests of section 15 for them.
//
// Boards are given in board coordinates: team A's own coordinates are the board's, and `b` places
// a team B unit by its board hex (sim-spec 5). Axial coordinates in comments are (q, r), with
// q = col − (row − (row & 1)) / 2. The neighbour directions, in team A's perspective order, are
// d0 (+1, 0), d1 (+1, −1), d2 (0, −1), d3 (−1, 0), d4 (−1, +1) and d5 (0, +1); team B's order is
// the same turned half round, so on the board it runs d3, d4, d5, d0, d1, d2.
//
// The knockback direction for v = H − O is the d with the largest 2·d.q·v.q + 2·d.r·v.r + d.q·v.r
// + d.r·v.q (sim-spec 10.4): d0 → 2v.q + v.r, d1 → v.q − v.r, d2 → −v.q − 2v.r, d3 → −2v.q − v.r,
// d4 → v.r − v.q, d5 → v.q + 2v.r.

import { describe, expect, it } from 'vitest';
import { select, type AbilityUnit, type SelectionContext } from '../src/combat/abilities.js';
import { Fight, simulateCombat, type PlacedUnit, type UnitState } from '../src/combat/combat.js';
import type { CombatEvent } from '../src/combat/events.js';
import type { ItemId } from '../src/data/items.js';
import type { Selector, UnitId } from '../src/data/units.js';
import { fromOffset, mirror, type Hex } from '../src/hex.js';
import type { Team } from '../src/types.js';
import { castsOf, dashesOf, displacesOf, hashEvents, input, ofType, placed, stepTo, type Displace } from './helpers.js';

/** A hex by its board (col, row). */
const at = (col: number, row: number): Hex => fromOffset({ col, row });

/** A team B unit placed on board hex (col, row): its own (6 − col, 7 − row) (sim-spec 5). */
const b = (unitId: UnitId, col: number, row: number, items: readonly ItemId[] = []): PlacedUnit => placed(unitId, 6 - col, 7 - row, 1, items);

/** The unit of `team` standing on board hex (col, row). */
function on(fight: Fight, team: Team, col: number, row: number): UnitState {
  const hex = at(col, row);
  return fight.state.units.find((u) => u.team === team && u.hex.q === hex.q && u.hex.r === hex.r)!;
}

function unitOf(fight: Fight, unitId: UnitState['unitId'], team: Team): UnitState {
  return fight.state.units.find((u) => u.unitId === unitId && u.team === team)!;
}

/** Stuns a unit, from itself, so that it acts again on `tick` (its stun's expiry tick, sim-spec 12.1). */
function stunUntil(fight: Fight, unit: UnitState, tick: number): void {
  fight.applyStatus(unit.id, unit.id, { kind: 'stun', seconds: (tick - fight.tick) / 30 });
}

function fill(unit: UnitState): void {
  Object.assign(unit, { mana: unit.base.maxMana });
}

/** Sets a unit's Health to `pct`% of its max Health. */
function healthPct(unit: UnitState, pct: number): void {
  Object.assign(unit, { health: Math.round((unit.stats.maxHealth * pct) / 100) });
}

/** What a unit did on its action steps: [tick, type] of its attacks, moves and casts. */
function actions(events: readonly CombatEvent[], unit: UnitState): [number, string][] {
  return events.flatMap((e) => ((e.type === 'attack' || e.type === 'move' || e.type === 'cast') && e.unit === unit.id ? [[e.tick, e.type]] : []));
}

/** [tick, target, amount] of the ability damage a unit dealt. */
function abilityHits(events: readonly CombatEvent[], source: UnitState): [number, number, number][] {
  return ofType(events, 'damage').flatMap((e) => (e.source === source.id && e.kind === 'ability' ? [[e.tick, e.target, e.amount]] : []));
}

/** [tick, to] of a unit's moves. */
function moves(events: readonly CombatEvent[], unit: UnitState): [number, Hex][] {
  return ofType(events, 'move').flatMap((e) => (e.unit === unit.id ? [[e.tick, e.to]] : []));
}

/** The `displace` event the spec gives for `unit` moved by `source` along `path`, from `tick` to `arriveTick`. */
function displace(tick: number, unit: UnitState, source: UnitState, kind: Displace['kind'], path: readonly Hex[], arriveTick: number): Displace {
  return { type: 'displace', tick, unit: unit.id, source: source.id, kind, path, departTick: tick, arriveTick };
}

describe('knockback (sim-spec 10.4 and 10.6)', () => {
  /**
   * Sauron on (1, 3), axial (0, 3), casts Sweep on tick 1 at Éomer on (1, 4), axial (−1, 4), next to
   * him in direction d4; the cone faces d4, and Legolas on (0, 5), axial (−2, 5), is on its middle
   * hex 2 away. The wind-up is 15 ticks: it lands on 16. 1.2 D at cost 5 is 480: 480 × 100 / 140 =
   * 342.86 → 343 on Éomer (Armor 40), 480 × 100 / 135 = 355.56 → 356 on Legolas (Armor 35).
   * Both are pushed along d4. Legolas goes first, as the farther: his first hex, axial (−3, 6) or
   * (0, 6), is free, and his second, axial (−4, 7), is off the board, so he moves 1 hex, arriving on
   * 21. Then Éomer: his first hex is Legolas's old one, free now, and his second is where Legolas
   * now stands, so he moves 1 hex too, arriving on 21. Both are stunned until 16.
   */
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
    // As above, but Legolas, the farther, has 1 Health: the Sweep kills him, so he isn't pushed, and
    // Éomer's path along d4 runs through Legolas's hex, (0, 5), to (0, 6), 2 hexes, arriving on 26.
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
    // Free from 16, both would act on 16; knocked back, they act first on 21, attacking Sauron,
    // who is then 2 from Éomer (Range 2) and 3 from Legolas (Range 4).
    const { fight, eomer, legolas, events } = sweepAtTheEdge();
    expect([legolas.hex, eomer.hex]).toEqual([at(0, 6), at(0, 5)]);
    events.push(...stepTo(fight, 25));
    for (const unit of [eomer, legolas]) expect(actions(events, unit)[0], unit.unitId).toEqual([21, 'attack']);
  });

  /**
   * Sauron on (2, 3), axial (1, 3), sweeps at Gimli on (3, 4), axial (1, 4), next to him in direction
   * d5. Éomer on (4, 4), axial (2, 4), is on the cone's hex d5 + d0, so v = (1, 1): d0 and d5 both
   * score 3, a tie that goes to d0, the earlier in team A's order. He goes first, 2 hexes along d0:
   * (5, 4) and (6, 4). Gimli, v = (0, 1), goes along d5: (3, 5) and (4, 6). Both arrive on 26.
   */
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
    // The same fight with the teams swapped is its mirror image: Sauron on team B, at (4, 4). On the
    // board Éomer's v is (−1, −1), a tie of d2 and d3, which goes to d3, earlier in team B's order.
    const { sauron, gimli, eomer, events } = sweep(ENEMIES_B, SAURON_A);
    expect(sauron.team).toBe('B');
    const mirrored = (path: readonly Hex[]) => path.map(mirror);
    expect(displacesOf(events)).toEqual([
      displace(16, eomer, sauron, 'knockback', mirrored([at(4, 4), at(5, 4), at(6, 4)]), 26),
      displace(16, gimli, sauron, 'knockback', mirrored([at(3, 4), at(3, 5), at(4, 6)]), 26),
    ]);
  });

  it('stops before a hex claimed by a dash still winding up', () => {
    // Sauron on (3, 3), axial (2, 3), sweeps at Gimli on (4, 4), axial (2, 4), in direction d5, and
    // would push him to (4, 5) and (5, 6). Grishnákh on (5, 3), axial (4, 3), casts Sneak on 10 at
    // Haldir, the enemy with the lowest Health, on (4, 6), axial (1, 6): the free hex next to Haldir
    // nearest Grishnákh is (4, 5), axial (2, 5), 2 away, which he claims, setting off on 21. On 16
    // Gimli's first hex is claimed: he isn't moved, with no event.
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
    // Gimli on (5, 6), axial (2, 6), 3 from Sauron on (3, 3), is stunned until 5; the cone faces d5,
    // his way. On 5 he moves to (4, 5), axial (2, 5), the cone's middle hex 2 away, arriving on 20. On
    // 16 the cone reaches him there, and v = (0, 2) pushes him along d5 from (4, 5): to (5, 6), his
    // old hex, then (5, 7), arriving on 26, when he acts again.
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
    // Théoden on (3, 3), axial (2, 3), charges through Gimli on (3, 4), axial (1, 4), along d4: line
    // (3, 4), (2, 5), (2, 6). The last two are free, so he claims (2, 6), sets off on 12 and arrives on
    // 27. The charge reaches Gimli on 17: 1.0 D at cost 4 is 350, 350 × 100 / 140 = 250. From the
    // line's start, v = (−1, 1): Gimli goes along d4 to (2, 5), free, arriving on 22. (From
    // Théoden's hex then, (2, 6), he would go the other way, to (3, 3).) The charge reaches (2, 5)
    // on 22 and finds Gimli there, but reaches each unit once.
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
    // Gimli on (2, 5), axial (0, 5), is on the second hex of Théoden's line, whose third, (2, 6), is
    // his destination. The charge strikes Gimli on 22; the hex beyond him, away from (3, 3), is (2, 6),
    // which Théoden has stood on since 12.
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
    // Treebeard: 480 × 100 / 160 (Armor 40 + 20) = 300. The Cave Troll: Armor 40, 342.86 → 343.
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
  /**
   * Sam on (4, 2), axial (3, 2), on 20% Health, casts Loyal on tick 1. Within 2 of him are Éomer on
   * (3, 3), axial (2, 3), on 50%, and Balin on (3, 2), axial (2, 2), on full Health; Legolas, on 10%
   * on (6, 0), is 3 away, and Sam himself is left out. So he locks Éomer, claims Éomer's hex
   * A = (3, 3) and holds his own, S = (4, 2), for him; d = 1, so his part ends on 13 + 5 = 18 and he
   * is ready on 21. Team B's Haldir is on (5, 5), axial (3, 5).
   *
   * Éomer (Range 2) is stunned until 5, when he steps off A towards Haldir: (4, 3), axial (3, 3), is
   * the first hex in his order within 2 of Haldir. Balin's only shortest path towards Haldir runs
   * through A (his d0 neighbour is Sam): with A free he would step onto it.
   */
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
    // A is empty from 5, but claimed: Balin goes round it on 6, and nobody moves onto it.
    expect(ofType(events, 'move').filter((e) => e.to.q === at(3, 3).q && e.to.r === at(3, 3).r)).toEqual([]);
    expect(sam.hex).toEqual(at(4, 2));
  });

  it('sets both off at the release, Sam first, each arriving 5d ticks later from wherever it stands, and heals the ally', () => {
    // Éomer sets off from (4, 3), where his move took him, for S. 0.8 H at cost 1 is 160.
    const { fight, sam, eomer } = loyal();
    const events = stepTo(fight, 17);
    // Each takes its new hex as it sets off on 13 (sim-spec 10.6, Displacement); checked on 17, before
    // they act from their arrival on 18.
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
    // Stunned on 7, in his wind-up: A is free again, and Balin, stunned until 8, steps onto it.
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
    // Sam on 1 Health; Éomer stays on A, untargetable until 15, so Haldir's first arrow, fired on 1,
    // goes to Sam, 3 away (Balin is 4), and lands on 1 + ceil(3 × 2.5) = 9. With S free, Balin,
    // stunned until 10, takes the shortest path to Haldir, through S, his d0 neighbour.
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
    // Éomer on 1 Health stays on A; Haldir's first arrow goes to him (3 away, ahead of Sam on the
    // tie-break) and kills him on 9. Nothing moves on 13 and nothing is healed; Sam is still ready on
    // 21. Balin, stunned until 14, then steps onto A.
    const { fight, sam, eomer, balin } = loyal({ mStunnedUntil: 14, eomer: 'stays', haldirFree: true });
    Object.assign(eomer, { health: 1 });
    // Checked on 20, before Sam acts on his ready tick, 21.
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
    // Treebeard on (2, 3), on 50% of 1,040, is the only ally within 2: no claims, ready on 16.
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
    // Two Sams. The first, on (2, 1) at 10%, casts on 1 and locks Haldir on (3, 1), at 20%. The
    // second, on (4, 1), casts on 2: the first Sam (10%, his hex held for Haldir) and Haldir (his hex
    // claimed) aren't candidates, so he locks Éomer on (4, 2), at 50%.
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
  /**
   * Treebeard on (3, 3), axial (2, 3), casts on tick 1 at Gimli on (3, 4), axial (1, 4), the nearest
   * enemy. Counted without Gimli, the enemies are Beregond on (2, 4), axial (0, 4), alone, and Haldir
   * on (6, 6), axial (3, 6), next to Éomer on (6, 7), axial (3, 7): the hexes with 2 within 1 are
   * theirs and axial (2, 7); of those, (3, 6) and (2, 7) are nearest Gimli (4 away), and (3, 6) has
   * the lower row. It is taken, so the landing hex is the free hex nearest it: of its neighbours on
   * the board, (5, 5) and (6, 5) have the lowest row, and (5, 5), axial (3, 5), the lower column.
   * (Counted with Gimli, Gimli and Beregond would score 2 too, and the centre would be Gimli's hex.)
   * Release 15 ticks later, on 16; the lob lands on 16 + 23 = 39. 1.0 D at cost 5 is 400: 400 × 100
   * / 140 = 285.71 → 286 on Gimli, 400 × 100 / 115 = 347.83 → 348 on Haldir.
   */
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
    // It stood on the landing hex until it moved off it on 39 (a move takes its destination as it starts).
    expect(ofType(events, 'move').filter((e) => e.unit === thrown.id).map((e) => [e.tick, e.from])).toEqual([[39, at(5, 5)]]);
    // Free of its stun from 16, it is busy in the air, and acts on its landing tick: Treebeard is 3 away.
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
    // Treebeard on (2, 3), axial (1, 3); Gimli on (3, 4), axial (1, 4); Beregond on (4, 4), axial
    // (2, 4). Counted without Gimli, every hex within 1 of Beregond scores 1, and Gimli's own hex is
    // nearest Gimli: the centre. Its free neighbours with the lowest row are (2, 3), Treebeard's, and
    // (3, 3): neither Gimli's hex nor Treebeard's counts, so the landing hex is (3, 3).
    const fight = new Fight(input([placed('treebeard', 2, 3)], [b('gimli', 3, 4), b('beregond', 4, 4)]));
    const [treebeard, gimli] = [unitOf(fight, 'treebeard', 'A'), unitOf(fight, 'gimli', 'B')];
    for (const unit of fight.state.units) if (unit !== treebeard) stunUntil(fight, unit, 400);
    fill(treebeard);
    const events = stepTo(fight, 16);
    expect(castsOf(events)[0]!.aims[1]!.centre).toEqual(at(3, 3));
    expect(displacesOf(events)).toEqual([displace(16, gimli, treebeard, 'throw', [at(3, 4), at(3, 3)], 39)]);
  });

  /**
   * A second Treebeard on (1, 3), axial (0, 3), whose nearest enemy is Beregond, casts after the
   * first. Counted without Beregond, his centre is Haldir's hex too (5 from Beregond, as is (2, 7);
   * Haldir's has the lower row), so his landing hex is (5, 5) if it is free, and otherwise (6, 5).
   */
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
    // The first Treebeard on 1 Health; team B's Legolas on (1, 7), axial (−2, 7), is 4 from both
    // Treebeards, and takes the first on the tie-break (his (3, 4) before the second's (5, 4), in team
    // B's perspective): his arrow, fired on 1, lands on 1 + ceil(4 × 2.5) = 11. The second casts on 12.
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
  /**
   * Grishnákh on (4, 4), axial (2, 4), stunned until 10, casts Sneak then at Haldir on (4, 1), axial
   * (4, 1), the enemy with the lowest Health: of the free hexes next to Haldir, axial (3, 2) and
   * (4, 2) are both 2 away, and team B's tie-break takes (4, 2), board (5, 2), its (1, 5) before
   * (2, 5). Release 10 + 11 = 21, arrival 21 + 10 = 31, ready 34.
   * Sauron on (3, 3), axial (2, 3), casts on tick 1 at Grishnákh, next to him in direction d5: on 16,
   * in Grishnákh's wind-up, 480 × 100 / 120 = 400 damage, and a knockback of 2 hexes along d5, to
   * (4, 5) and (5, 6), arriving on 26.
   */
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
      // A 0.1 s stun: 3 ticks.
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
    // 1.2 D at cost 1 is 240: 240 × 100 / 115 = 208.70 → 209 on Haldir (Armor 15), on the dash's arrival.
    expect(abilityHits(events, grishnakh)).toEqual([[31, haldir.id, 209]]);
    expect(actions(events, grishnakh).filter(([tick]) => tick > 10)[0]![0]).toBe(34);
  });

  it('keeps a caster displaced and then interrupted busy until its displacement arrives', () => {
    // Stunned on 18 until 21: the interrupt frees him from the cast, and his mana is back at max, but
    // he is in the air until 26, when he casts again. The interrupted dash never sets off.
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
    // Caster (3, 3), axial (2, 3), at 20%; (2, 3) is 1 away at 50%; (1, 3), axial (0, 3), 2 away at
    // 40%; (0, 0) 5 away at 10%.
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
    // 100 / 300 = 33.3…% against 33 / 100 = 33%: the second is lower.
    expect(pick(2, false, caster, [unit('A', 2, 3, 100, 300), unit('A', 4, 3, 33, 100)])).toMatchObject([{ hex: at(4, 3) }]);
    // Both at 50%: (2, 3) is 1 away, (1, 3) 2.
    expect(pick(2, false, caster, [unit('A', 1, 3, 250), unit('A', 2, 3, 250)])).toMatchObject([{ hex: at(2, 3) }]);
    // Both at 50% and 1 away: (3, 2), on row 2, comes before (2, 3), on row 3.
    expect(pick(2, false, caster, [unit('A', 2, 3, 250), unit('A', 3, 2, 250)])).toMatchObject([{ hex: at(3, 2) }]);
    // The same in team B's mirrored perspective.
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
