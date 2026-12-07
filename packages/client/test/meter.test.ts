import { fromOffset, simulateCombat, type CombatEvent, type SpawnEvent } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { fightBoards } from '../src/boards.js';
import { meterRows, meterTotal } from '../src/meter.js';

const hex = fromOffset({ col: 0, row: 0 });
const spawn = (unit: number, unitId: SpawnEvent['unitId'], team: 'A' | 'B', owner: number | null = null): SpawnEvent => ({
  type: 'spawn',
  tick: 0,
  unit,
  unitId,
  team,
  hex,
  star: 1,
  summon: owner !== null || unitId === 'eye-nazgul',
  owner,
});
const damage = (source: number, target: number, amount: number, damageType: 'physical' | 'magic' | 'true' = 'physical', absorbed = 0): CombatEvent => ({
  type: 'damage',
  tick: 1,
  source,
  target,
  amount,
  absorbed,
  damageType,
  crit: false,
  kind: 'attack',
  savedBy: null,
  poison: false,
});

// Team A: Gothmog (0) with a grunt (3), and Sam (1). Team B: Gimli (2) and the Eye's Nazgûl (4).
const events: CombatEvent[] = [
  spawn(0, 'gothmog', 'A'),
  spawn(1, 'sam', 'A'),
  spawn(2, 'gimli', 'B'),
  spawn(3, 'orc-grunt', 'A', 0),
  spawn(4, 'eye-nazgul', 'B'),
  damage(0, 2, 100, 'magic'),
  damage(3, 2, 30),
  damage(1, 2, 50, 'true', 20),
  damage(2, 3, 40),
  damage(4, 1, 70),
  { type: 'heal', tick: 2, source: 1, target: 1, amount: 25, gift: null },
  { type: 'shield', tick: 2, source: 3, target: 0, amount: 60, expiresTick: 100, gift: null },
  { type: 'death', tick: 3, unit: 1, executedBy: null },
];

describe('damage meter', () => {
  it("counts damage dealt in full, with a summon's in its owner's row, most first", () => {
    expect(meterRows(events, 'A', 'dealt')).toEqual([
      { unit: 0, unitId: 'gothmog', star: 1, dead: false, total: 130, parts: [{ part: 'physical', amount: 30 }, { part: 'magic', amount: 100 }] },
      { unit: 1, unitId: 'sam', star: 1, dead: true, total: 50, parts: [{ part: 'true', amount: 50 }] },
    ]);
  });

  it("totals a team's damage dealt, its summons' included, for the drawer's head", () => {
    expect(meterTotal(meterRows(events, 'A', 'dealt'))).toBe(180);
    expect(meterTotal(meterRows(events, 'B', 'dealt'))).toBe(110);
    expect(meterTotal([])).toBe(0);
  });

  it('counts damage taken, with what a summon took in its owner’s row', () => {
    expect(meterRows(events, 'A', 'taken').map((r) => [r.unitId, r.total])).toEqual([
      ['sam', 70],
      ['gothmog', 40],
    ]);
  });

  it('counts an execute for no one, dealt or taken, as it has no damage event', () => {
    // Gimli (2) executed by Gothmog (0) after the fight above: the Health it took is no one's.
    const executed: CombatEvent[] = [...events, { type: 'death', tick: 4, unit: 2, executedBy: 0 }];
    expect(meterRows(executed, 'A', 'dealt').map((r) => [r.unitId, r.total])).toEqual(meterRows(events, 'A', 'dealt').map((r) => [r.unitId, r.total]));
    expect(meterRows(executed, 'B', 'taken').map((r) => [r.unitId, r.total, r.dead])).toEqual([
      ['gimli', 180, true],
      ['eye-nazgul', 0, false],
    ]);
  });

  it('counts healing and shielding', () => {
    expect(meterRows(events, 'A', 'healing').map((r) => [r.unitId, r.parts])).toEqual([
      ['gothmog', [{ part: 'shield', amount: 60 }]],
      ['sam', [{ part: 'heal', amount: 25 }]],
    ]);
  });

  it("gives a summon with no owner, the Eye's Nazgûl, its own row, and lists units that did nothing", () => {
    expect(meterRows(events, 'B', 'dealt').map((r) => [r.unitId, r.total])).toEqual([
      ['eye-nazgul', 70],
      ['gimli', 40],
    ]);
  });

  it('counts a save’s damage as what the unit took, with no overkill, and its Grace’s heal for the Grace’s giver', () => {
    // Gimli (2) with Grace from Sam (1), whose blow from Gothmog (0) would have killed him: he took 8, down to 1
    // Health, then Sam's Grace healed him 345.
    const saved: CombatEvent[] = [
      ...events,
      { ...damage(0, 2, 8), tick: 5, savedBy: 1 } as CombatEvent,
      { type: 'heal', tick: 5, source: 1, target: 2, amount: 345, gift: null },
    ];
    const total = (list: CombatEvent[], team: 'A' | 'B', tab: 'dealt' | 'taken' | 'healing', unitId: string) =>
      meterRows(list, team, tab).find((r) => r.unitId === unitId)!.total;
    expect(total(saved, 'A', 'dealt', 'gothmog') - total(events, 'A', 'dealt', 'gothmog')).toBe(8);
    expect(total(saved, 'B', 'taken', 'gimli') - total(events, 'B', 'taken', 'gimli')).toBe(8);
    expect(total(saved, 'A', 'healing', 'sam') - total(events, 'A', 'healing', 'sam')).toBe(345);
  });

  it('counts a poison’s damage for its poisoner in its type’s part, after its death too, and a Wounded heal as what it restored', () => {
    // The lair preset against the full preset, seed 53: Shelob (1) poisons Aragorn (10) for 160 true damage a
    // second, four ticks, three of them after she dies on 308; Aragorn's Andúril heals him 120, Wounded.
    const events = simulateCombat({ seed: 53, stage: 2, teams: fightBoards('lair', 'full', 53) }).events;
    expect(events).toContainEqual({ type: 'death', tick: 308, unit: 1, executedBy: null });
    const upTo = (tick: number) => events.filter((e) => e.tick <= tick);
    const trueDealt = (list: CombatEvent[]) => meterRows(list, 'A', 'dealt').find((r) => r.unitId === 'shelob')!.parts.find((p) => p.part === 'true')?.amount ?? 0;
    expect(trueDealt(upTo(304))).toBe(0);
    expect(trueDealt(upTo(395))).toBe(640);
    expect(meterRows(upTo(395), 'A', 'dealt').find((r) => r.unitId === 'shelob')!.dead).toBe(true);
    const healing = (list: CombatEvent[]) => meterRows(list, 'B', 'healing').find((r) => r.unitId === 'aragorn')!.total;
    expect(healing(upTo(391)) - healing(upTo(390))).toBe(120 + 240);
  });

  it('breaks ties by unit id', () => {
    expect(meterRows(events.slice(0, 5), 'A', 'dealt').map((r) => r.unit)).toEqual([0, 1]);
  });

  it("adds up to a real fight's damage, Gothmog's grunts included", () => {
    const result = simulateCombat({
      seed: 3,
      stage: 2,
      teams: {
        A: [{ unitId: 'gothmog', star: 3, col: 3, row: 3, items: [] }],
        B: [{ unitId: 'gimli', star: 2, col: 3, row: 3, items: [] }],
      },
    });
    const dealt = result.events.filter((e) => e.type === 'damage' && result.events.some((s) => s.type === 'spawn' && s.unit === e.source && s.team === 'A'));
    // The grunts do some of it.
    expect(dealt.some((e) => e.type === 'damage' && e.source !== 0)).toBe(true);
    const rows = meterRows(result.events, 'A', 'dealt');
    expect(rows.map((r) => r.unitId)).toEqual(['gothmog']);
    expect(rows[0]!.total).toBe(dealt.reduce((sum, e) => sum + (e.type === 'damage' ? e.amount : 0), 0));
  });
});

describe("the meter's Gift part", () => {
  it("counts heals and shields a Gift gave as a part of their own, after the rest, by Gift", () => {
    const withGifts: CombatEvent[] = [
      spawn(0, 'gothmog', 'A'),
      spawn(1, 'sam', 'A'),
      { type: 'shield', tick: 0, source: 0, target: 0, amount: 200, expiresTick: 240, gift: 'light-of-valinor' },
      { type: 'shield', tick: 0, source: 1, target: 1, amount: 200, expiresTick: 240, gift: 'light-of-valinor' },
      { type: 'heal', tick: 30, source: 0, target: 0, amount: 12, gift: 'hands-of-the-king' },
      { type: 'heal', tick: 30, source: 0, target: 1, amount: 40, gift: null },
      { type: 'heal', tick: 60, source: 0, target: 0, amount: 12, gift: 'hands-of-the-king' },
    ];
    expect(meterRows(withGifts, 'A', 'healing')).toEqual([
      {
        unit: 0,
        unitId: 'gothmog',
        star: 1,
        dead: false,
        total: 264,
        parts: [
          { part: 'heal', amount: 40 },
          { part: 'gift', amount: 24, gift: 'hands-of-the-king' },
          { part: 'gift', amount: 200, gift: 'light-of-valinor' },
        ],
      },
      { unit: 1, unitId: 'sam', star: 1, dead: false, total: 200, parts: [{ part: 'gift', amount: 200, gift: 'light-of-valinor' }] },
    ]);
    // Only the Healing tab has them.
    expect(meterRows(withGifts, 'A', 'dealt').every((row) => row.parts.length === 0)).toBe(true);
  });

  it('follows a real fight with Gifts', () => {
    const fight = simulateCombat({
      seed: 3,
      stage: 2,
      teams: { A: [{ unitId: 'gimli', star: 1, col: 3, row: 3, items: [] }], B: [{ unitId: 'sam', star: 1, col: 3, row: 3, items: [] }] },
      gifts: { A: ['light-of-valinor', 'hands-of-the-king'], B: [] },
    });
    const [gimli] = meterRows(fight.events, 'A', 'healing');
    const gifts = gimli!.parts.filter((p) => p.part === 'gift').map((p) => p.gift);
    expect(gifts[0]).toBe('hands-of-the-king');
    expect(gifts).toContain('light-of-valinor');
  });
});
