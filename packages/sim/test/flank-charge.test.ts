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

const chargeHits = (events: readonly CombatEvent[]) =>
  ofType(events, 'damage')
    .filter((e) => e.kind === 'trait')
    .map((e) => [e.tick, e.source, e.target, e.amount, e.crit]);

function hold(fight: Fight, riders: readonly UnitState[], ridersFrom = 60): void {
  for (const unit of fight.state.units) stunUntil(fight, unit, riders.includes(unit) ? ridersFrom : 300);
}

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
    const everyone = [unitOf(fight, 'sharku', 'A'), unitOf(fight, 'gamling', 'A'), unitOf(fight, 'gimli', 'B'), unitOf(fight, 'haldir', 'B')];
    expect(ofType(fight.step(), 'move').map((e) => e.unit).sort()).toEqual(everyone.map((u) => u.id).sort());
  });

  it('charges the farthest enemy within 3 hexes at tick 60, makes it the target and deals the damage on arrival', () => {
    const { fight, sharku, haldir } = far();
    const before = stepTo(fight, 59);
    expect(dashesOf(before)).toEqual([]);
    const tick60 = stepTo(fight, 60);
    expect(dashesOf(tick60)).toEqual([{ type: 'dash', tick: 60, unit: sharku.id, from: at(2, 3), to: at(1, 5), departTick: 60, arriveTick: 70, kind: 'flank' }]);
    expect(hexEquals(sharku.hex, at(1, 5))).toBe(true);
    expect(sharku.target).toBe(haldir.id);
    expect(tick60.filter((e) => (e.type === 'attack' || e.type === 'move' || e.type === 'cast') && e.unit === sharku.id)).toEqual([]);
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
    const fight = new Fight(input([placed('gamling', 4, 3), placed('sharku', 0, 0)], [b('gimli', 4, 4)]));
    const [gamling, gimli] = [unitOf(fight, 'gamling', 'A'), unitOf(fight, 'gimli', 'B')];
    hold(fight, [gamling]);
    const tick60 = stepTo(fight, 60);
    expect(dashesOf(tick60)).toEqual([]);
    expect(chargeHits(tick60)).toEqual([[60, gamling.id, gimli.id, 71, false]]);
    expect(gamling.target).toBe(gimli.id);
    const after = stepTo(fight, 63);
    expect(after.filter((e) => e.type === 'attack' && e.unit === gamling.id).map((e) => e.tick)).toEqual([63]);
  });

  it('charges its current target when no enemy is within 3, and deals the damage if it ends next to it', () => {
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
