// Roster slice B's Despair: the Mouth of Sauron's The Herald's tokens (docs/design.md sections 5 and
// 7, Damage; docs/sim-spec.md sections 3, 9.1, 10.3, 12.1 and 14), and the "Despair" item of section
// 15's roster slice B tests.
//
// Despair is subtracted from the source's damage amps: amplified = raw × max(0, 100 + amps − despair)
// / 100 × overtime, with the strongest Despair on the source when the damage lands (sim-spec 9.1).
//
// Written from the spec before the build: the new ids, the `despair` effect and status are read
// through casts so that this file compiles before the data and the types have them. Despair is put
// on a unit directly with `{ kind: 'despair', pct, seconds }`, the effect sim-spec 10.3 gives it.
//
// Boards are given in board coordinates: `b` places a team B unit by its board hex (sim-spec 5).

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

/** Puts Despair of `pct` on `target` from `source` for `seconds`, as the `despair` effect would (sim-spec 10.3). */
function despair(fight: Fight, source: UnitState, target: UnitState, pct: number, seconds: number): void {
  fight.applyStatus(source.id, target.id, { kind: 'despair', pct, seconds } as unknown as StatusEffect);
}

function abilityHits(events: readonly CombatEvent[], source: UnitState): [number, number, number][] {
  return ofType(events, 'damage').flatMap((e) => (e.source === source.id && e.kind === 'ability' ? [[e.tick, e.target, e.amount]] : []));
}

/** `caster` with full mana on team A against `B`; every other unit stunned until 400. */
function casting(casterId: string, A: readonly PlacedUnit[], B: readonly PlacedUnit[]) {
  const fight = new Fight(input(A, B));
  const caster = unitOf(fight, casterId, 'A');
  for (const unit of fight.state.units) if (unit !== caster) stunUntil(fight, unit, 400);
  fill(caster);
  return { fight, caster };
}

describe('the Herald’s tokens (sim-spec 10.5)', () => {
  it('puts Despair of 25% for 4 s on the target and the enemies next to it, with a `status` event of `despair`', () => {
    // The Mouth of Sauron (cost 4 Support, Range 3) on (3, 1), axial (3, 1), casts on tick 1 with a 0.5 s
    // wind-up: it lands on 16, and Despair expires on 16 + 120 = 136. Gimli on (3, 4) and Dáin on
    // (4, 4) are both 3 away, and the target is Gimli, the lower column; Dáin is next to him. Haldir on
    // (0, 7) is out of the area. 0.8 D at cost 4 is 280 magic: 280 × 100 / 140 = 200 on Gimli (Magic
    // Resist 40), 280 × 100 / 155 = 180.65 → 181 on Dáin (cost 4 Tank, 55).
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
    // Pippin on (3, 4) and Sam on (4, 4), two Hobbits with a shrug each, are both 3 from the Mouth on
    // (3, 1); the target is Pippin, the lower column, and Sam is next to him. Sam is also stun immune.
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
  /**
   * Gríma (cost 1, Ability Power 100) on (3, 1) casts Wormtongue on 1, landing on 16: 0.8 D, 160 magic,
   * on Gimli (Magic Resist 40) on (3, 4), 3 away. Without Despair: 160 × 100 / 140 = 114.29 → 114.
   */
  function wormtongue() {
    const { fight, caster: grima } = casting('grima', [a('grima', 3, 1)], [b('gimli', 3, 4)]);
    return { fight, grima, gimli: unitOf(fight, 'gimli', 'B') };
  }

  it('cuts ability damage by its percent', () => {
    // 160 × (100 − 25) / 100 = 120: 120 × 100 / 140 = 85.71 → 86.
    const { fight, grima, gimli } = wormtongue();
    despair(fight, gimli, grima, 25, 4);
    expect(abilityHits(stepTo(fight, 16), grima)).toEqual([[16, gimli.id, 86]]);
  });

  it('is taken off the amps, so a unit with +15% in 25% Despair deals 90%', () => {
    // The Ringwraith (Nazgûl, cost 2) with Sauron on his team has the Dark Lord's +15%. Black Breath is
    // 1.2 D magic at cost 2, 300: × (100 + 15 − 25) / 100 = 270, and 270 × 100 / 140 = 192.86 → 193 on
    // Gimli. Without Despair, 345 → 246.43 → 246.
    const run = (pct: number) => {
      const { fight, caster: ringwraith } = casting('ringwraith', [a('ringwraith', 3, 1), a('sauron', 0, 0)], [b('gimli', 3, 4)]);
      if (pct > 0) despair(fight, ringwraith, ringwraith, pct, 4);
      return abilityHits(stepTo(fight, 40), ringwraith).map(([, , amount]) => amount);
    };
    expect(run(0)).toEqual([246]);
    expect(run(25)).toEqual([193]);
  });

  it('can’t take the damage below 0', () => {
    // Despair of 150% with no amps: max(0, 100 − 150) = 0.
    const { fight, grima, gimli } = wormtongue();
    despair(fight, gimli, grima, 150, 4);
    stepTo(fight, 16);
    expect(gimli.health).toBe(gimli.stats.maxHealth);
  });

  it('cuts basic attacks too', () => {
    // Haldir (cost 1 Archer, Attack Damage 46) on (3, 1), in 25% Despair for 30 s, shoots Gimli (Armor
    // 40). A hit that doesn't crit: 46 × 75 / 100 = 34.5, × 100 / 140 = 24.64 → 25. Crits are left out,
    // as their rounding sits on a half.
    const fight = new Fight(input([a('haldir', 3, 1)], [b('gimli', 3, 4)]));
    const [haldir, gimli] = [unitOf(fight, 'haldir', 'A'), unitOf(fight, 'gimli', 'B')];
    stunUntil(fight, gimli, 400);
    despair(fight, gimli, haldir, 25, 30);
    const hits = ofType(stepTo(fight, 240), 'damage').filter((e) => e.source === haldir.id && e.kind === 'attack' && !e.crit);
    expect(hits.length).toBeGreaterThan(0);
    for (const hit of hits) expect(hit.amount).toBe(25);
  });

  it('applies only the strongest, a weaker one acting once the stronger ends, each with its own event', () => {
    // 50% for 1 s (until 30) and 25% for 4 s (until 120), both put on Gríma on tick 0. Her first cast
    // lands on 16 in 50%: 80 → 57.14 → 57. Given full mana on 40, she casts on 41 and lands on 56, in
    // 25%: 86.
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
    // Both units stunned for 40 s from tick 0. On tick 960, two full seconds into overtime, a 4 s
    // Despair still lasts 120 ticks, to 1080, while a 4 s slow put on then lasts
    // Math.round(120 × 0.8) = 96, to 1056 (sim-spec 6.1).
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

  /**
   * Haldir on team B, on (3, 4), on 1 Health and in Despair, casts Lórien volley on 1 (0.4 s, release
   * 13) at the 3 nearest enemies: Beregond on (3, 3), 1 away, and Gimli on (3, 0), 4 away, whose arrow
   * lands on 13 + ceil(4 × 30 / 12) = 23. Beregond, stunned until 14, strikes Haldir on 14 and the blow
   * lands on 21: Haldir dies with the arrow in flight. Gamling, stunned far off, keeps team B in the fight. 0.7 D at cost 1 is 140; in 25% Despair, 105, and
   * 105 × 100 / 140 = 75 on Gimli (Armor 40). Without it, 100.
   */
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
    // Despair until 22: after the death on 21, before the landing on 23 (sim-spec 9.1: "as it was when it died").
    const { haldir, gimli, events } = arrowFromTheDead(22 / 30);
    expect(ofType(events, 'death').map((e) => [e.tick, e.unit])).toEqual([[21, haldir.id]]);
    expect(abilityHits(events, haldir).filter(([, target]) => target === gimli.id)).toEqual([[23, gimli.id, 75]]);
  });

  it('gives the same event log for the same input', () => {
    const fight = input([a('mouth-of-sauron', 3, 1), a('gimli', 3, 3), a('legolas', 0, 0)], [b('aragorn', 3, 4), b('gandalf', 2, 7), b('beregond', 4, 4)], 6);
    expect(hashEvents(simulateCombat(fight).events)).toBe(hashEvents(simulateCombat(fight).events));
  });
});
