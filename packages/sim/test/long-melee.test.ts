// Blows or projectiles by template, and long melee (docs/sim-spec.md sections 7.2 and 9): a unit on a
// melee template strikes with blows whatever its Range, so Éomer, Treebeard and Sauron strike from
// 2 hexes; one on a ranged template fires projectiles; monsters and summons go by their Range.
//
// Boards are in board coordinates: `b` places a team B unit by its board hex (sim-spec 5).

import { describe, expect, it } from 'vitest';
import { Fight, type PlacedUnit, type UnitState } from '../src/combat/combat.js';
import type { CombatEvent } from '../src/combat/events.js';
import type { FighterId, MonsterId } from '../src/data/monsters.js';
import type { UnitId } from '../src/data/units.js';
import { distance, fromOffset, type Hex } from '../src/hex.js';
import type { Team } from '../src/types.js';
import { input, ofType, placed, stepTo } from './helpers.js';

const at = (col: number, row: number): Hex => fromOffset({ col, row });
const b = (unitId: UnitId, col: number, row: number): PlacedUnit => placed(unitId, 6 - col, 7 - row);
const monster = (unitId: MonsterId, col: number, row: number): PlacedUnit => ({ unitId, star: 1, col, row, items: [] });

function unitOf(fight: Fight, unitId: FighterId | 'orc-grunt', team: Team): UnitState {
  return fight.state.units.find((u) => u.unitId === unitId && u.team === team)!;
}

function stunUntil(fight: Fight, unit: UnitState, tick: number): void {
  fight.applyStatus(unit.id, unit.id, { kind: 'stun', seconds: (tick - fight.tick) / 30 });
}

/** The ticks and targets of the damage a unit's basic attacks dealt. */
function landed(events: readonly CombatEvent[], source: UnitState): [number, number][] {
  return ofType(events, 'damage').flatMap((e) => (e.source === source.id && e.kind === 'attack' ? [[e.tick, e.target] as [number, number]] : []));
}

describe('long melee', () => {
  it.each(['eomer', 'treebeard', 'sauron'] as const)('%s strikes with a blow from 2 hexes, landing 7 ticks later, without moving', (id) => {
    // The attacker on (3, 2) is 2 from Gimli on (3, 4): axial (2, 2) and (1, 4) (sim-spec 5).
    const fight = new Fight(input([placed(id, 3, 2)], [b('gimli', 3, 4)]));
    const [attacker, gimli] = [unitOf(fight, id, 'A'), unitOf(fight, 'gimli', 'B')];
    expect(distance(attacker.hex, gimli.hex)).toBe(2);
    stunUntil(fight, gimli, 30);
    const events = stepTo(fight, 8);
    expect(ofType(events, 'attack').filter((e) => e.unit === attacker.id)).toEqual([
      { type: 'attack', tick: 1, unit: attacker.id, target: gimli.id, ranged: false, hitTick: 8 },
    ]);
    expect(landed(events, attacker)).toEqual([[8, gimli.id]]);
    expect(ofType(events, 'move').filter((e) => e.unit === attacker.id)).toEqual([]);
  });

  /**
   * Éomer, untargetable, swings at Gimli 2 hexes off on tick 1, and is stunned from then on. Gimli,
   * stunned for tick 1, walks on tick 2 towards an ally of Éomer's.
   */
  function walk(A: PlacedUnit[], B: PlacedUnit[]) {
    const fight = new Fight(input(A, B));
    const [eomer, gimli] = [unitOf(fight, 'eomer', 'A'), unitOf(fight, 'gimli', 'B')];
    fight.applyStatus(eomer.id, eomer.id, { kind: 'untargetable', seconds: 1 });
    for (const unit of fight.state.units) if (unit !== eomer && unit !== gimli) stunUntil(fight, unit, 40);
    stunUntil(fight, gimli, 2);
    const events = stepTo(fight, 1);
    stunUntil(fight, eomer, 40);
    events.push(...stepTo(fight, 10));
    expect(ofType(events, 'attack').filter((e) => e.unit === eomer.id)).toMatchObject([{ tick: 1, target: gimli.id, ranged: false, hitTick: 8 }]);
    return { events, eomer, gimli };
  }

  it('wastes a blow whose target is beyond Range 2 when it lands', () => {
    // Grishnákh and the Ringwraith leap next to Sam on (3, 7) at tick 0, to (3, 6) and (4, 6).
    // Gimli on (3, 4), axial (1, 4), targets the Ringwraith, first in his own perspective's
    // tie-break, and steps to (3, 5), axial (1, 5): 3 from Éomer on (3, 2), axial (2, 2).
    const away = walk([placed('eomer', 3, 2), placed('grishnakh', 0, 0), placed('ringwraith', 6, 0)], [b('gimli', 3, 4), b('sam', 3, 7)]);
    expect(ofType(away.events, 'move').filter((e) => e.unit === away.gimli.id)).toMatchObject([{ tick: 2, to: at(3, 5) }]);
    expect(landed(away.events, away.eomer)).toEqual([]);
  });

  it('lands a blow whose target has moved but is still within Range 2', () => {
    // Gimli targets Legolas on (2, 2), axial (1, 2), and steps to (2, 3), axial (1, 3): 1 from Éomer.
    const near = walk([placed('eomer', 3, 2), placed('legolas', 2, 2)], [b('gimli', 3, 4)]);
    expect(ofType(near.events, 'move').filter((e) => e.unit === near.gimli.id)).toMatchObject([{ tick: 2, to: at(2, 3) }]);
    expect(landed(near.events, near.eomer)).toEqual([[8, near.gimli.id]]);
  });
});

describe('ranged templates', () => {
  it('fire projectiles at their own Range: Pippin and Radagast at 3, and move when 4 away', () => {
    for (const id of ['pippin', 'radagast', 'elrond'] as const) {
      // (3, 1) is axial (3, 1); (3, 4) is axial (1, 4), 3 away; (3, 5) is axial (1, 5), 4 away.
      const inRange = new Fight(input([placed(id, 3, 1)], [b('gimli', 3, 4)]));
      const [shooter, gimli] = [unitOf(inRange, id, 'A'), unitOf(inRange, 'gimli', 'B')];
      stunUntil(inRange, gimli, 30);
      // 3 hexes at 12 a second: 1 + ceil(3 × 30 / 12) = 9 (sim-spec 9).
      const events = stepTo(inRange, 9);
      expect(ofType(events, 'attack').filter((e) => e.unit === shooter.id), id).toEqual([
        { type: 'attack', tick: 1, unit: shooter.id, target: gimli.id, ranged: true, hitTick: 9 },
      ]);
      expect(landed(events, shooter), id).toEqual([[9, gimli.id]]);

      const outOfRange = new Fight(input([placed(id, 3, 1)], [b('gimli', 3, 5)]));
      stunUntil(outOfRange, unitOf(outOfRange, 'gimli', 'B'), 30);
      const tick1 = outOfRange.step();
      expect(ofType(tick1, 'attack'), id).toEqual([]);
      expect(ofType(tick1, 'move').map((e) => e.unit), id).toEqual([unitOf(outOfRange, id, 'A').id]);
    }
  });
});

describe('monsters and summons', () => {
  it('strike with blows at Range 1 and fire projectiles at Range 2 or more', () => {
    // Each monster stands its Range from Sam: the Watcher (Range 2) 2 away, the goblin archer (3) 3
    // away, the warg (1) next to him.
    for (const [id, col, row, ranged, hitTick] of [
      ['watcher', 3, 2, true, 1 + Math.ceil((2 * 30) / 12)],
      ['goblin-archer', 3, 1, true, 1 + Math.ceil((3 * 30) / 12)],
      ['warg', 3, 3, false, 8],
    ] as const) {
      const fight = new Fight(input([monster(id, col, row)], [b('sam', 3, 4)]));
      const [unit, sam] = [unitOf(fight, id, 'A'), unitOf(fight, 'sam', 'B')];
      stunUntil(fight, sam, 30);
      expect(ofType(fight.step(), 'attack'), id).toEqual([{ type: 'attack', tick: 1, unit: unit.id, target: sam.id, ranged, hitTick }]);
    }
  });

  it('give Orc grunts, at Range 1, blows', () => {
    const fight = new Fight(input([placed('grishnakh', 3, 3), placed('gorbag', 0, 0)], [b('gimli', 3, 4)]));
    const events = stepTo(fight, 120);
    const grunt = unitOf(fight, 'orc-grunt', 'A');
    const attacks = ofType(events, 'attack').filter((e) => e.unit === grunt.id);
    expect(attacks.length).toBeGreaterThan(0);
    for (const attack of attacks) expect(attack).toMatchObject({ ranged: false, hitTick: attack.tick + 7 });
  });
});

describe('melee templates', () => {
  it('strike with blows for every unit on a melee template, and fire projectiles for every unit on a ranged one', () => {
    // A unit on each template, next to Sam, attacking on tick 1 (sim-spec 7.2).
    for (const [id, ranged] of [
      ['sam', false], // Tank
      ['gimli', false], // Bruiser
      ['eowyn', false], // Fighter
      ['merry', false], // Skirmisher
      ['legolas', true], // Archer
      ['gandalf', true], // Caster
      ['galadriel', true], // Support
    ] as const) {
      const fight = new Fight(input([placed(id, 3, 3)], [b('sam', 3, 4)]));
      const [unit, sam] = [unitOf(fight, id, 'A'), unitOf(fight, 'sam', 'B')];
      stunUntil(fight, sam, 30);
      // 1 hex: a blow lands on 8, a projectile on 1 + ceil(30 / 12) = 4.
      expect(ofType(fight.step(), 'attack'), id).toEqual([{ type: 'attack', tick: 1, unit: unit.id, target: sam.id, ranged, hitTick: ranged ? 4 : 8 }]);
    }
  });
});
