// The flank charge, the Rider trait (docs/design.md section 4, docs/sim-spec.md sections 6.2, 6.4,
// 10.4, 12.3 and 14): from tick 60, at its first act when it isn't stunned or busy, each Rider
// charges once: to the farthest enemy within 3 hexes with a free hex next to it, else its current
// target; the bonus damage lands on arrival, or at once for a Rider already next to the enemy.
//
// Boards are in board coordinates: `b` places a team B unit by its board hex, (6 − col, 7 − row) in
// its own perspective (sim-spec 5). Axial coordinates are worked out in the comments.

import { describe, expect, it } from 'vitest';
import { Fight, simulateCombat, type PlacedUnit, type UnitState } from '../src/combat/combat.js';
import type { CombatEvent } from '../src/combat/events.js';
import type { ItemId } from '../src/data/items.js';
import type { UnitId } from '../src/data/units.js';
import { distance, fromOffset, hexEquals, mirror, type Hex } from '../src/hex.js';
import type { Team } from '../src/types.js';
import { castsOf, dashesOf, hashEvents, input, ofType, placed, stepTo } from './helpers.js';

const at = (col: number, row: number): Hex => fromOffset({ col, row });
const b = (unitId: UnitId, col: number, row: number, items: readonly ItemId[] = []): PlacedUnit => placed(unitId, 6 - col, 7 - row, 1, items);

function unitOf(fight: Fight, unitId: UnitId, team: Team): UnitState {
  return fight.state.units.find((u) => u.unitId === unitId && u.team === team)!;
}

function stunUntil(fight: Fight, unit: UnitState, tick: number): void {
  fight.applyStatus(unit.id, unit.id, { kind: 'stun', seconds: (tick - fight.tick) / 30 });
}

/** The flank charges' trait damage: [tick, source, target, amount, crit]. */
const chargeHits = (events: readonly CombatEvent[]) =>
  ofType(events, 'damage')
    .filter((e) => e.kind === 'trait')
    .map((e) => [e.tick, e.source, e.target, e.amount, e.crit]);

/** Stuns the given Riders until `ridersFrom` and everyone else until tick 300, so nothing moves before the charges. */
function hold(fight: Fight, riders: readonly UnitState[], ridersFrom = 60): void {
  for (const unit of fight.state.units) stunUntil(fight, unit, riders.includes(unit) ? ridersFrom : 300);
}

/**
 * Sharku on (2, 3), axial (1, 3), with Gamling far off for the trait (2 Riders: 100 damage). Gimli on
 * (4, 4), axial (2, 4), is 2 from him; Haldir on (2, 6), axial (−1, 6), and Legolas on (4, 6), axial
 * (1, 6), are 3; both in row 6, so Haldir, in the lower column, wins the tie-break (sim-spec 5).
 */
const FAR = input([placed('sharku', 2, 3), placed('gamling', 6, 0)], [b('gimli', 4, 4), b('haldir', 2, 6), b('legolas', 4, 6)]);

function far(ridersFrom = 60) {
  const fight = new Fight(FAR);
  const sharku = unitOf(fight, 'sharku', 'A');
  hold(fight, [sharku], ridersFrom);
  return { fight, sharku, haldir: unitOf(fight, 'haldir', 'B') };
}

describe('the flank charge', () => {
  it('doesn’t move a Rider at tick 0', () => {
    const fight = new Fight(input([placed('sharku', 2, 0), placed('gamling', 4, 0)], [b('gimli', 3, 4), b('haldir', 3, 7)]));
    expect(dashesOf(fight.events)).toEqual([]);
    expect(chargeHits(fight.events)).toEqual([]);
    // They walk from tick 1 like anyone else: Gimli and Haldir, out of range too, walk with them.
    const everyone = [unitOf(fight, 'sharku', 'A'), unitOf(fight, 'gamling', 'A'), unitOf(fight, 'gimli', 'B'), unitOf(fight, 'haldir', 'B')];
    expect(ofType(fight.step(), 'move').map((e) => e.unit).sort()).toEqual(everyone.map((u) => u.id).sort());
  });

  it('charges the farthest enemy within 3 hexes at tick 60, makes it the target and deals the damage on arrival', () => {
    const { fight, sharku, haldir } = far();
    const before = stepTo(fight, 59);
    expect(dashesOf(before)).toEqual([]);
    const tick60 = stepTo(fight, 60);
    // Haldir's free neighbours nearest Sharku are (2, 5) and (1, 5), axial (0, 5) and (−1, 5), both
    // 2 away; (1, 5) is in the lower column. 2 hexes at 5 ticks a hex: it arrives on 70 (sim-spec 10.4).
    expect(dashesOf(tick60)).toEqual([{ type: 'dash', tick: 60, unit: sharku.id, from: at(2, 3), to: at(1, 5), departTick: 60, arriveTick: 70, kind: 'flank' }]);
    expect(hexEquals(sharku.hex, at(1, 5))).toBe(true);
    expect(sharku.target).toBe(haldir.id);
    // The charge is the whole act.
    expect(tick60.filter((e) => (e.type === 'attack' || e.type === 'move' || e.type === 'cast') && e.unit === sharku.id)).toEqual([]);
    // 100 physical against Haldir's Armor 15 (Archer, cost 1): 86.96 → 87, which can't crit.
    expect(chargeHits(stepTo(fight, 69))).toEqual([]);
    expect(chargeHits(stepTo(fight, 70))).toEqual([[70, sharku.id, haldir.id, 87, false]]);
  });

  it('keeps the Rider busy until 3 ticks after it arrives', () => {
    const { fight, sharku } = far();
    const events = stepTo(fight, 73);
    const acts = events.filter((e) => (e.type === 'attack' || e.type === 'move' || e.type === 'cast') && e.unit === sharku.id);
    expect(acts.map((e) => [e.type, e.tick])).toEqual([['attack', 73]]);
  });

  it('charges even at full mana, and casts at its first act once it is ready', () => {
    const { fight, sharku } = far();
    stepTo(fight, 59);
    Object.assign(sharku, { mana: sharku.base.maxMana });
    const events = stepTo(fight, 73);
    expect(dashesOf(events)).toMatchObject([{ tick: 60, unit: sharku.id, kind: 'flank' }]);
    expect(castsOf(events).map((e) => [e.tick, e.unit])).toEqual([[73, sharku.id]]);
  });

  it('waits while the Rider is stunned, and charges at its first act after', () => {
    const { fight, sharku } = far(90);
    expect(dashesOf(stepTo(fight, 89))).toEqual([]);
    expect(dashesOf(stepTo(fight, 90))).toEqual([{ type: 'dash', tick: 90, unit: sharku.id, from: at(2, 3), to: at(1, 5), departTick: 90, arriveTick: 100, kind: 'flank' }]);
  });

  it('isn’t stopped by a stun once it has set off, nor is its damage', () => {
    const { fight, sharku, haldir } = far();
    stepTo(fight, 60);
    fight.applyStatus(haldir.id, sharku.id, { kind: 'stun', seconds: 1 });
    expect(chargeHits(stepTo(fight, 70))).toEqual([[70, sharku.id, haldir.id, 87, false]]);
    expect(hexEquals(sharku.hex, at(1, 5))).toBe(true);
  });

  it('charges once a fight', () => {
    const { fight, sharku } = far();
    const events = stepTo(fight, 280);
    expect(dashesOf(events).filter((e) => e.unit === sharku.id)).toHaveLength(1);
    expect(chargeHits(events)).toHaveLength(1);
  });

  it('chooses in the Rider’s own perspective: team B charges the same enemy on the mirrored board', () => {
    // The same board turned round: the Riders are team B and Haldir's and Legolas's tie is broken in
    // B's perspective. In board columns Legolas would come first.
    const fight = new Fight(input(FAR.teams.B, FAR.teams.A));
    const [sharku, haldir] = [unitOf(fight, 'sharku', 'B'), unitOf(fight, 'haldir', 'A')];
    hold(fight, [sharku]);
    const events = stepTo(fight, 70);
    expect(dashesOf(events)).toEqual([
      { type: 'dash', tick: 60, unit: sharku.id, from: mirror(at(2, 3)), to: mirror(at(1, 5)), departTick: 60, arriveTick: 70, kind: 'flank' },
    ]);
    expect(chargeHits(events)).toEqual([[70, sharku.id, haldir.id, 87, false]]);
  });

  it('deals the damage at once to an enemy next to it, without a dash', () => {
    // Gamling on (4, 3), axial (3, 3), next to Gimli on (4, 4), axial (2, 4), the only enemy within
    // 3. 100 physical against Gimli's Armor 40 (Bruiser, cost 3): 71.43 → 71.
    const fight = new Fight(input([placed('gamling', 4, 3), placed('sharku', 0, 0)], [b('gimli', 4, 4)]));
    const [gamling, gimli] = [unitOf(fight, 'gamling', 'A'), unitOf(fight, 'gimli', 'B')];
    hold(fight, [gamling]);
    const tick60 = stepTo(fight, 60);
    expect(dashesOf(tick60)).toEqual([]);
    expect(chargeHits(tick60)).toEqual([[60, gamling.id, gimli.id, 71, false]]);
    expect(gamling.target).toBe(gimli.id);
    // Busy until 60 + 3, as a charge of no hexes arrives at once.
    const after = stepTo(fight, 63);
    expect(after.filter((e) => e.type === 'attack' && e.unit === gamling.id).map((e) => e.tick)).toEqual([63]);
  });

  it('charges its current target when no enemy is within 3, and deals the damage if it ends next to it', () => {
    // Sharku on (2, 0), axial (2, 0), and Gamling on (4, 0), axial (4, 0), are 7 from Gimli on (3, 7),
    // axial (0, 7). Sharku's nearest free hexes next to him are (3, 6) and (4, 6), 6 away: he takes
    // (3, 6), in the lower column. Gamling then takes (4, 6), 6 away. Both arrive on 60 + 30 = 90.
    const fight = new Fight(input([placed('sharku', 2, 0), placed('gamling', 4, 0)], [b('gimli', 3, 7)]));
    const [sharku, gamling, gimli] = [unitOf(fight, 'sharku', 'A'), unitOf(fight, 'gamling', 'A'), unitOf(fight, 'gimli', 'B')];
    hold(fight, [sharku, gamling]);
    const events = stepTo(fight, 90);
    expect(dashesOf(events)).toEqual([
      { type: 'dash', tick: 60, unit: sharku.id, from: at(2, 0), to: at(3, 6), departTick: 60, arriveTick: 90, kind: 'flank' },
      { type: 'dash', tick: 60, unit: gamling.id, from: at(4, 0), to: at(4, 6), departTick: 60, arriveTick: 90, kind: 'flank' },
    ]);
    expect(chargeHits(events)).toEqual([
      [90, sharku.id, gimli.id, 71, false],
      [90, gamling.id, gimli.id, 71, false],
    ]);
  });

  it('deals no damage for a fallback charge that doesn’t end next to its target', () => {
    // Beregond on (0, 4), axial (−2, 4), is Sharku's nearest enemy, 4 away from (0, 0), and every
    // hex next to him is taken: Gimli (an ally of Sharku's) on (0, 3), Sam on (1, 4) and Haldir on
    // (0, 5). No enemy is within 3. Sharku charges the free hex nearest Beregond that is closest to
    // him: (0, 2) and (1, 2) are both 2 from Beregond and 2 from Sharku, and (0, 2) is in the lower
    // column. He arrives on 70, 2 from Beregond.
    const fight = new Fight(
      input([placed('gimli', 0, 3), placed('sharku', 0, 0), placed('gamling', 6, 0)], [b('beregond', 0, 4), b('sam', 1, 4), b('haldir', 0, 5)]),
    );
    const [sharku, gamling, beregond] = [unitOf(fight, 'sharku', 'A'), unitOf(fight, 'gamling', 'A'), unitOf(fight, 'beregond', 'B')];
    hold(fight, [sharku, gamling]);
    const events = stepTo(fight, 60);
    expect(dashesOf(events).filter((e) => e.unit === sharku.id)).toEqual([
      { type: 'dash', tick: 60, unit: sharku.id, from: at(0, 0), to: at(0, 2), departTick: 60, arriveTick: 70, kind: 'flank' },
    ]);
    expect(sharku.target).toBe(beregond.id);
    expect(distance(sharku.hex, beregond.hex)).toBe(2);
    events.push(...stepTo(fight, 75));
    expect(chargeHits(events).filter(([, source]) => source === sharku.id)).toEqual([]);
  });

  it('sends a Nazgûl Rider at its team’s prey while Hunters of the Ring is active', () => {
    // Khamûl and the Witch-king: two Nazgûl and two Riders. Gimli on (4, 4), holding the most items,
    // is the prey, 2 from Khamûl on (2, 3); Haldir and Legolas are farther, 3 away. Next to Gimli,
    // (3, 3) and (3, 4) are both 1 from Khamûl; (3, 3) is in the lower row. He arrives on 65.
    // 100 × (1 + 20%) = 120 physical against Armor 40: 85.71 → 86.
    const fight = new Fight(input([placed('khamul', 2, 3), placed('witch-king', 6, 0)], [b('gimli', 4, 4, ['blade']), b('haldir', 2, 6), b('legolas', 4, 6)]));
    const [khamul, gimli] = [unitOf(fight, 'khamul', 'A'), unitOf(fight, 'gimli', 'B')];
    hold(fight, [khamul]);
    expect(ofType(fight.events, 'prey')).toEqual([{ type: 'prey', tick: 0, team: 'A', unit: gimli.id }]);
    const events = stepTo(fight, 65);
    expect(dashesOf(events)).toEqual([{ type: 'dash', tick: 60, unit: khamul.id, from: at(2, 3), to: at(3, 3), departTick: 60, arriveTick: 65, kind: 'flank' }]);
    expect(khamul.target).toBe(gimli.id);
    expect(chargeHits(events)).toEqual([[65, khamul.id, gimli.id, 86, false]]);
  });

  it('gives the same event log for the same input', () => {
    const board = [placed('theoden', 3, 3), placed('eomer', 2, 3), placed('sharku', 4, 2), placed('khamul', 1, 2), placed('gamling', 5, 1), placed('legolas', 3, 0)];
    const fight = input(board, [placed('gimli', 3, 3), placed('dain', 2, 3), placed('beregond', 4, 3), placed('haldir', 1, 0), placed('gandalf', 5, 0)], 11);
    expect(hashEvents(simulateCombat(fight).events)).toBe(hashEvents(simulateCombat(fight).events));
  });
});
