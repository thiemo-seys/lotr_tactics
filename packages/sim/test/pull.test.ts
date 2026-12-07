// Roster slice B's pull: the Olog-hai's Troll's grip (docs/design.md sections 4, Large, and 5;
// docs/sim-spec.md sections 10.3, 10.4 Pull, 10.5, 10.6 Pulls, 12.3 Stout hearts and 14), and the
// "Pull" item of section 15's roster slice B tests.
//
// Written from the spec before the build: the new ids, effects and events are read through casts so
// that this file compiles before the data and the event types have them.
//
// Boards are given in board coordinates: team A's own coordinates are the board's, and `b` places a
// team B unit by its board hex (sim-spec 5). Axial coordinates in comments are (q, r), with
// q = col − (row − (row & 1)) / 2, and distance (|dq| + |dr| + |dq + dr|) / 2.
//
// The Olog-hai (sim-spec 10.5, design 5): cost 4, Bruiser, Mordor, Guardian, Large. Troll's grip is
// `farthestEnemyWithin(3)`: pull next to self; damage 1.2 D physical, with a 0.5 s wind-up (15 ticks)
// and a strike. 1.2 D at cost 4 is 1.2 × 200 × 1.75 = 420 physical (sim-spec 10.2). Alone on his team
// no trait of his is active, so no shield and no grunts. Cast on tick 1, he releases on 16; the smash
// lands at 16 + 5d, and he is ready 3 ticks after that (sim-spec 10.6).
//
// He stands on (3, 3), axial (2, 3). His neighbours: (4, 3) (3, 3)ax, (4, 2) (3, 2)ax, (3, 2) (2, 2)ax,
// (2, 3) (1, 3)ax, (3, 4) (1, 4)ax and (4, 4) (2, 4)ax.

import { describe, expect, it } from 'vitest';
import { Fight, simulateCombat, type PlacedUnit, type UnitState } from '../src/combat/combat.js';
import type { CombatEvent } from '../src/combat/events.js';
import type { ItemId } from '../src/data/items.js';
import type { UnitId } from '../src/data/units.js';
import { fromOffset, mirror, type Hex } from '../src/hex.js';
import type { Star, Team } from '../src/types.js';
import { castsOf, displacesOf, hashEvents, input, ofType, placed, shrugEventsOf, stepTo } from './helpers.js';

/** A hex by its board (col, row). */
const at = (col: number, row: number): Hex => fromOffset({ col, row });

/** A team A unit on board hex (col, row); the id is a string so slice B's ids compile before the data has them. */
const a = (unitId: string, col: number, row: number, items: readonly ItemId[] = [], star: Star = 1): PlacedUnit => placed(unitId as UnitId, col, row, star, items);

/** A team B unit placed on board hex (col, row): its own (6 − col, 7 − row) (sim-spec 5). */
const b = (unitId: string, col: number, row: number, items: readonly ItemId[] = [], star: Star = 1): PlacedUnit => placed(unitId as UnitId, 6 - col, 7 - row, star, items);

const OLOG = 'olog-hai';

function unitOf(fight: Fight, unitId: string, team: Team): UnitState {
  return fight.state.units.find((u) => u.unitId === unitId && u.team === team)!;
}

/** Stuns a unit, from itself, so that it acts again on `tick` (its stun's expiry tick, sim-spec 12.1). */
function stunUntil(fight: Fight, unit: UnitState, tick: number): void {
  fight.applyStatus(unit.id, unit.id, { kind: 'stun', seconds: (tick - fight.tick) / 30 });
}

function fill(unit: UnitState): void {
  Object.assign(unit, { mana: unit.base.maxMana });
}

/** [tick, target, amount] of the ability damage a unit dealt. */
function abilityHits(events: readonly CombatEvent[], source: UnitState): [number, number, number][] {
  return ofType(events, 'damage').flatMap((e) => (e.source === source.id && e.kind === 'ability' ? [[e.tick, e.target, e.amount]] : []));
}

/** What a unit did on its action steps: [tick, type] of its attacks, moves and casts. */
function actions(events: readonly CombatEvent[], unit: UnitState): [number, string][] {
  return events.flatMap((e) => ((e.type === 'attack' || e.type === 'move' || e.type === 'cast') && e.unit === unit.id ? [[e.tick, e.type]] : []));
}

/** [tick, to] of a unit's moves. */
function moves(events: readonly CombatEvent[], unit: UnitState): [number, Hex][] {
  return ofType(events, 'move').flatMap((e) => (e.unit === unit.id ? [[e.tick, e.to]] : []));
}

/** The `displace` event sim-spec 14 gives for a pull of `unit` by `source` along `path`, set off on `tick`. */
function pulled(tick: number, unit: UnitState, source: UnitState, path: readonly Hex[], arriveTick: number) {
  return { type: 'displace', tick, unit: unit.id, source: source.id, kind: 'pull', path, departTick: tick, arriveTick };
}

/**
 * The Olog-hai on (3, 3) with `A`'s other units, against `B`, with full mana; every other unit is
 * stunned until `free[unitId]` or 400.
 */
function grip(B: readonly PlacedUnit[], options: { A?: readonly PlacedUnit[]; free?: Readonly<Record<string, number>> } = {}) {
  const fight = new Fight(input([a(OLOG, 3, 3), ...(options.A ?? [])], B));
  const olog = unitOf(fight, OLOG, 'A');
  for (const unit of fight.state.units) if (unit !== olog) stunUntil(fight, unit, options.free?.[unit.unitId] ?? 400);
  fill(olog);
  return { fight, olog };
}

describe('the pull (sim-spec 10.4 and 10.6, Pulls)', () => {
  /**
   * Haldir on (3, 6), axial (0, 6), is 3 from the Olog-hai: the farthest enemy within 3. Of the
   * hexes next to the Olog-hai, (3, 4) and (4, 4) are both 2 from him ((1, 4) and (2, 4) axial);
   * the others are 3 or 4. Both are in row 4, and team A's tie-break takes the lower column, (3, 4).
   * So d = 2: the smash is due on 16 + 10 = 26, and he is ready on 29. Haldir (cost 1 Archer, Armor
   * 15) takes 420 × 100 / 115 = 365.22 → 365.
   */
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
    // Nothing moves before the release, and nothing lands.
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
    // The Olog-hai stays on his hex throughout.
    expect(olog.hex).toEqual(at(3, 3));
  });

  it('chooses the enemy and the destination with the section 5 tie-break in each side’s perspective', () => {
    // Haldir on (1, 5), axial (−1, 5), and Gimli on (5, 6), axial (2, 6), are both 3 from the
    // Olog-hai; team A's tie-break takes the lower row, Haldir's 5. Of the Olog-hai's neighbours, (2, 3)
    // and (3, 4), axial (1, 3) and (1, 4), are 2 from Haldir, the rest 3 or more: the lower row, (2, 3).
    // d = 2, so Haldir arrives on 26. Mirrored, with the Olog-hai on team B, the same choice in team
    // B's perspective gives the mirror images; board coordinates would have taken Gimli and the other hex.
    const run = (ologTeam: Team) => {
      // In both fights the Olog-hai is on his own (3, 3) and the enemies on their own (5, 2) and (1, 1):
      // board (1, 5) and (5, 6) on team B, and their mirror images on team A.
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
    // Haldir on (3, 7), axial (0, 7), is 4 away.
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
    // Gimli on (2, 4), axial (0, 4), 2 from the Olog-hai, is stunned until 2. In team B's order his
    // first step towards the Olog-hai would be (3, 4), axial (1, 4); it is claimed, so he goes elsewhere.
    // Haldir, on (3, 6), is still the farthest within 3, and is pulled onto (3, 4) on 16.
    const { fight, olog } = grip([b('haldir', 3, 6), b('gimli', 2, 4)], { free: { gimli: 2 } });
    const [haldir, gimli] = [unitOf(fight, 'haldir', 'B'), unitOf(fight, 'gimli', 'B')];
    const events = stepTo(fight, 16);
    expect(moves(events, gimli)).toHaveLength(1);
    expect(moves(events, gimli)[0]![0]).toBe(2);
    expect(moves(events, gimli)[0]![1]).not.toEqual(at(3, 4));
    expect(displacesOf(events)).toEqual([pulled(16, haldir, olog, [at(3, 6), at(3, 4)], 26)]);
  });

  it('claims it from the pulled unit too, which is pulled from where it stands at the release and arrives at release + 5d', () => {
    // Gimli on (4, 5), axial (2, 5), is 2 from the Olog-hai, straight along d5: the only hex next to
    // him 1 from Gimli is (4, 4), axial (2, 4), so d = 1 and the smash is due on 21. It is also the
    // only hex next to the Olog-hai that Gimli could step onto, and it is claimed: he steps elsewhere on
    // 2, and is pulled from that hex on 16, still arriving on 21. Gimli (cost 3 Bruiser, Armor 40)
    // takes 420 × 100 / 140 = 300.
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
    // Gimli on (3, 4): his own hex is the destination, at distance 0.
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
    // Sauron (cost 5 Bruiser, Armor 50) on (3, 6): no destination, so d = 0. 420 × 100 / 150 = 280.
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
    // Pippin on (3, 6) and Sam on (6, 7), 5 away: two Hobbits, a shrug each. Pippin's destination is
    // (3, 4), claimed at the cast, d = 2; on 16 he shrugs the pull off, and the smash lands on him on
    // 26 where he stands. Pippin (cost 1 Archer, Armor 15): 365.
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
    // Haldir becomes untargetable on 10, for 1 s. Gimli on (2, 4), stunned until 17, then steps onto
    // (3, 4), the first hex in team B's order next to the Olog-hai, now free.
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
    // His four neighbours on team A's half hold stunned allies, none of them a Captain (whose file would
    // give him an amp), and (3, 4) and (4, 4) stunned enemies; Haldir on (3, 6) is still the farthest
    // within 3.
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
    // The board above, with Pippin where Haldir stood, the farthest enemy within 3, and Sam out of reach
    // so the Hobbits' trait is active. A pull with no destination isn't a displacement (design 4,
    // sim-spec 12.3 step 1), so Pippin's stout heart keeps its shrug.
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
    // Stunned on 7, in his wind-up: Gimli on (2, 4), stunned until 8, steps onto (3, 4), free again.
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
    // On 1 Health; Beregond on (4, 4), next to him, strikes him on 1 and the blow lands on 8. Gamling,
    // stunned far off, keeps team A in the fight.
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
    // Beregond on (4, 4), stunned until 17, strikes the Olog-hai, on 1 Health from 16, on 17; the blow
    // lands on 24, before the smash is due on 26.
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
    // Haldir, stunned until 10 at full mana, casts Lórien volley on 10 (0.4 s, release 22) at the
    // Olog-hai, 3 away at the cast. Pulled on 16, in his wind-up, he isn't interrupted; his arrow leaves
    // on 22 and lands on 22 + ceil(3 × 30 / 12) = 30, the flight worked out at the cast. 0.7 D at cost 1
    // is 140: 140 × 100 / 145 (the Olog-hai's Armor, 30 + 15) = 96.55 → 97.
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
