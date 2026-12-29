import { describe, expect, it } from 'vitest';
import { creditsOf, fightTotals } from '../src/combat/credit.js';
import type { CombatEvent, SpawnEvent } from '../src/combat/events.js';
import { fromOffset } from '../src/hex.js';

const spawn = (unit: number, unitId: SpawnEvent['unitId'], team: SpawnEvent['team'], owner: number | null = null): SpawnEvent => ({
  type: 'spawn', tick: 0, unit, unitId, team, hex: fromOffset({ col: unit, row: 0 }), star: 1, summon: owner !== null, owner,
});
const damage = (source: number, target: number, amount: number, absorbed = 0): CombatEvent => ({
  type: 'damage', tick: 1, source, target, amount, absorbed, damageType: 'physical', crit: false, kind: 'attack', savedBy: null, poison: false,
});
const events: CombatEvent[] = [
  spawn(0, 'gothmog', 'A'),
  spawn(1, 'sam', 'B'),
  spawn(2, 'orc-grunt', 'A', 0),
  damage(0, 1, 100, 60),
  damage(2, 1, 30),
  damage(1, 2, 40),
  { type: 'heal', tick: 2, source: 1, target: 1, amount: 25, gift: null },
  { type: 'shield', tick: 2, source: 1, target: 1, amount: 50, expiresTick: 90, gift: null },
];

describe('whose damage and healing it is (sim-spec section 14)', () => {
  it("credits a summon's to its owner, absorbed damage in full, and shields as healing", () => {
    expect(fightTotals(events).map(({ spawn: { unitId }, dealt, taken, healing }) => [unitId, dealt, taken, healing])).toEqual([
      ['gothmog', 100 + 30, 40, 0],
      ['sam', 40, 100 + 30, 25 + 50],
    ]);
  });

  it('gives each amount of damage to its source and its target', () => {
    expect([...creditsOf(events)].slice(0, 2)).toEqual([{ kind: 'dealt', unit: 0, event: events[3] }, { kind: 'taken', unit: 1, event: events[3] }]);
  });
});
