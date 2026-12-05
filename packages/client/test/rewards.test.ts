import { PLAYER, type GiftId, type GiftRecord, type OwnedUnit } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { REWARD, arcInto, arcPoints, flightDelay, pickedReward } from '../src/rewards.js';

type Picker = Parameters<typeof pickedReward>[1];

const record = (gift: GiftId, changes: Partial<GiftRecord> = {}): GiftRecord => ({ gift, gold: 0, xp: 0, rerolls: 0, items: [], units: [], ...changes });
const bench = (...units: (OwnedUnit | null)[]): (OwnedUnit | null)[] => [...units, ...Array<null>(PLAYER.benchSize - units.length).fill(null)];
const board = (): (OwnedUnit | null)[] => Array<null>(28).fill(null);

const before: Picker = {
  gifts: ['second-breakfast'],
  giftRecords: [record('second-breakfast')],
  giftOffer: ['pocketses', 'bilbos-purse', 'muster-of-rohan'],
  items: ['blade'],
  board: board(),
  bench: bench({ id: 1, unitId: 'eomer', star: 1, items: [] }),
  waiting: [],
};

const after = (gift: GiftId, changes: Partial<GiftRecord>, view: Partial<Picker> = {}): Picker => ({
  ...before,
  gifts: [...before.gifts, gift],
  giftRecords: [...before.giftRecords, record(gift, changes)],
  giftOffer: null,
  ...view,
});

describe("a Gift's reward arriving", () => {
  it('flies the gold of a Gift of gold to the gold tile, from the picked card', () => {
    expect(pickedReward(before, after('bilbos-purse', { gold: 12 }))).toEqual({ gift: 'bilbos-purse', tier: 'silver', option: 1, flights: [{ kind: 'gold', amount: 12 }] });
  });

  it('flies each item drawn to its chip in the tray, in the order drawn', () => {
    const reward = pickedReward(before, after('pocketses', { items: ['cloak', 'bow'] }, { items: ['blade', 'cloak', 'bow'] }))!;
    expect(reward.option).toBe(0);
    expect(reward.flights).toEqual([
      { kind: 'item', item: 'cloak', index: 1 },
      { kind: 'item', item: 'bow', index: 2 },
    ]);
  });

  it('flies each unit to its bench slot, to the copy it merged into, or to the bench’s right end while it waits', () => {
    const view = {
      bench: bench({ id: 1, unitId: 'eomer', star: 1, items: [] }, { id: 7, unitId: 'theoden', star: 1, items: [] }),
    };
    expect(pickedReward(before, after('muster-of-rohan', { units: ['theoden', 'eowyn'] }, { ...view, waiting: ['eowyn'] }))!.flights).toEqual([
      { kind: 'unit', unitId: 'theoden', place: { bench: 1 } },
      { kind: 'unit', unitId: 'eowyn', place: null },
    ]);
    // Two more Éomers merge into the one on the bench, which keeps its id at 2★.
    const merged = { bench: bench({ id: 1, unitId: 'eomer', star: 2, items: [] }) };
    const twoEomers = { ...before, bench: bench({ id: 1, unitId: 'eomer', star: 1, items: [] }, { id: 2, unitId: 'eomer', star: 1, items: [] }) };
    expect(pickedReward(twoEomers, after('muster-of-rohan', { units: ['eomer'] }, merged))!.flights).toEqual([{ kind: 'unit', unitId: 'eomer', place: { bench: 0 } }]);
  });

  it('shows nothing for a Gift that gives nothing at once, or when no Gift was picked', () => {
    expect(pickedReward(before, after('beorns-honey', {}))).toBeNull();
    expect(pickedReward(before, after('road-goes-ever-on', {}))).toBeNull();
    expect(pickedReward(before, { ...before, gold: 99 } as Picker)).toBeNull();
    expect(pickedReward(null, after('bilbos-purse', { gold: 12 }))).toBeNull();
  });

  it('shows an automatic pick the same, from the offer as it was', () => {
    const auto = pickedReward(before, after('muster-of-rohan', { units: [] }, { gifts: [...before.gifts, 'muster-of-rohan'] }));
    // A unit Gift that found no unit has nothing to fly.
    expect(auto).toBeNull();
    const offerless = pickedReward({ ...before, giftOffer: null }, after('smaugs-hoard', { gold: 25 }));
    expect(offerless).toMatchObject({ option: null, tier: 'gold', flights: [{ kind: 'gold', amount: 25 }] });
  });

  it('times flights 0.6 s each, 0.12 s apart, after the card folds', () => {
    expect(REWARD).toMatchObject({ flight: 0.6, stagger: 0.12 });
    expect(flightDelay(0)).toBe(REWARD.fold);
    expect(flightDelay(2)).toBeCloseTo(REWARD.fold + 0.24);
  });

  it('fly along an arc that rises above both ends', () => {
    const from = { x: 100, y: 300 };
    const to = { x: 500, y: 400 };
    const points = arcPoints(from, to, 10);
    expect(points[0]).toEqual(from);
    expect(points[10]!.x).toBeCloseTo(500);
    expect(points[10]!.y).toBeCloseTo(400);
    expect(Math.min(...points.map((p) => p.y))).toBeLessThan(300);
    const middle = arcInto({ x: 0, y: 0 }, from, to, 0.5);
    expect(middle.x).toBeCloseTo(300);
  });
});
