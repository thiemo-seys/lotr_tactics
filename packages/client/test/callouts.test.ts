import { createCombat, type CombatEvent, type CombatInput, type GiftId, type PlacedUnit, type UnitId } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { CALLOUT, calloutInto, calloutsOf, castSpent, giftManaOf, type CalloutFrame } from '../src/callouts.js';
import { Opening } from '../src/opening.js';

const placed = (unitId: UnitId, col: number, row: number): PlacedUnit => ({ unitId, star: 1, col, row, items: [] });
// Gimli in the front row, Legolas in the back row; Gandalf on the other side.
const input = (A: readonly GiftId[], B: readonly GiftId[] = []): CombatInput => ({
  seed: 1,
  stage: 2,
  teams: { A: [placed('gimli', 3, 3), placed('legolas', 3, 0)], B: [placed('gandalf', 3, 3), placed('sam', 2, 2)] },
  gifts: { A, B },
});

describe('Gift callouts', () => {
  it("make a plaque for each gift event, in their order, stacked on each team's side 0.15 s apart", () => {
    const combat = createCombat(input(['high-ground', 'beorns-honey', 'light-of-valinor'], ['gandalfs-fireworks', 'horn-of-helm']));
    const callouts = calloutsOf(combat.events);
    expect(callouts.map((c) => [c.team, c.gift, c.slot, c.start])).toEqual([
      ['A', 'high-ground', 0, 0],
      ['A', 'beorns-honey', 1, CALLOUT.stagger],
      ['B', 'gandalfs-fireworks', 0, 0],
      ['A', 'light-of-valinor', 2, 2 * CALLOUT.stagger],
      ['B', 'horn-of-helm', 1, CALLOUT.stagger],
    ]);
    expect(callouts[0]).toMatchObject({ name: 'High Ground', tier: 'silver' });
    expect(callouts[4]).toMatchObject({ name: 'Horn of Helm Hammerhand', tier: 'mithril' });
    // Gifts with no event, such as The Fellowship and crests, have no plaque.
    expect(calloutsOf(createCombat(input(['fellowship', 'shire-folk', 'last-alliance'])).events)).toEqual([]);
  });

  it('slide in as each Gift’s turn in the lead-in starts, one turn apart on each side', () => {
    const combat = createCombat(input(['high-ground', 'beorns-honey', 'light-of-valinor'], ['gandalfs-fireworks', 'horn-of-helm']));
    // Three turns of a second after the still board: the last ends at tick 0.
    const opening = new Opening(combat.events, { still: 1, turn: 1 });
    expect(calloutsOf(combat.events, opening).map((c) => [c.team, c.gift, c.start])).toEqual([
      ['A', 'high-ground', -3],
      ['A', 'beorns-honey', -2],
      ['B', 'gandalfs-fireworks', -3],
      ['A', 'light-of-valinor', -1],
      ['B', 'horn-of-helm', -2],
    ]);
  });

  it('slide in, hold 1.6 s, fade over 0.3 s and go', () => {
    const frame: CalloutFrame = { opacity: 0, offset: 0 };
    const at = (seconds: number, still = false) => ({ ...calloutInto(frame, { start: 1 }, seconds, still) });
    expect(at(0.9)).toEqual({ opacity: 0, offset: 1 });
    const sliding = at(1 + CALLOUT.slide / 2);
    expect(sliding.opacity).toBeGreaterThan(0);
    expect(sliding.offset).toBeGreaterThan(0);
    expect(sliding.offset).toBeLessThan(1);
    expect(at(1 + CALLOUT.slide)).toEqual({ opacity: 1, offset: 0 });
    expect(at(1 + CALLOUT.slide + CALLOUT.hold - 0.01)).toEqual({ opacity: 1, offset: 0 });
    expect(at(1 + CALLOUT.slide + CALLOUT.hold + CALLOUT.fade / 2).opacity).toBeCloseTo(0.5);
    expect(at(1 + CALLOUT.slide + CALLOUT.hold + CALLOUT.fade - 1e-9).opacity).toBeCloseTo(0);
    expect(at(1 + CALLOUT.slide + CALLOUT.hold + CALLOUT.fade + 0.01)).toEqual({ opacity: 0, offset: 1 });
    expect(CALLOUT).toMatchObject({ hold: 1.6, fade: 0.3, stagger: 0.15 });
  });

  it('stay on under reduced motion, without sliding', () => {
    const frame: CalloutFrame = { opacity: 0, offset: 0 };
    expect({ ...calloutInto(frame, { start: 0 }, 0.01, true) }).toEqual({ opacity: 1, offset: 0 });
    expect({ ...calloutInto(frame, { start: 0 }, 1, true) }).toEqual({ opacity: 1, offset: 0 });
    expect(calloutInto(frame, { start: 0 }, CALLOUT.slide + CALLOUT.hold + CALLOUT.fade / 2, true).opacity).toBeCloseTo(0.5);
  });
});

describe("a mana Gift's tint", () => {
  it('covers the mana each listed unit got from its Gifts, capped at its max, in the highest tier', () => {
    const combat = createCombat(input(['gandalfs-fireworks', 'wisdom-of-the-istari'], ['gandalfs-fireworks']));
    const parts = giftManaOf(combat.events, combat.state.units);
    for (const unit of combat.state.units) {
      const part = parts.get(unit.id);
      if (unit.base.maxMana <= 0 || unit.base.startMana >= unit.base.maxMana) {
        expect(part).toBeUndefined();
        continue;
      }
      const gift = unit.team === 'A' ? 35 : 15;
      expect(part).toEqual({ from: unit.base.startMana, to: Math.min(unit.base.startMana + gift, unit.base.maxMana), max: unit.base.maxMana, tier: unit.team === 'A' ? 'mithril' : 'silver' });
      // The fight starts the unit with that mana.
      expect(unit.mana).toBe(part!.to);
    }
    // Stat Gifts give no mana to tint.
    expect(giftManaOf(createCombat(input(['beorns-honey'])).events, combat.state.units).size).toBe(0);
  });

  it('ends with the first cast, when the mana falls', () => {
    expect(castSpent(70, 0)).toBe(true);
    expect(castSpent(30, 40)).toBe(false);
    expect(castSpent(40, 40)).toBe(false);
  });

  it('reads only gift events', () => {
    const combat = createCombat(input(['gandalfs-fireworks']));
    const units = combat.state.units;
    const reached = units.filter((u) => u.team === 'A' && u.base.maxMana > 0 && u.base.startMana < u.base.maxMana).map((u) => u.id);
    const other = units.find((u) => !reached.includes(u.id) && u.base.maxMana > 0 && u.base.startMana < u.base.maxMana)!;
    expect(reached.length).toBeGreaterThan(0);
    const events: CombatEvent[] = [
      // Events that name a unit and a Gift, even a mana Gift, but aren't `gift` events: they add no mana to tint.
      { type: 'heal', tick: 0, source: other.id, target: other.id, amount: 50, gift: 'gandalfs-fireworks' },
      { type: 'shield', tick: 0, source: other.id, target: other.id, amount: 50, expiresTick: 40, gift: 'light-of-valinor' },
      { type: 'gift', tick: 0, team: 'A', gift: 'gandalfs-fireworks', units: reached },
    ];
    expect([...giftManaOf(events, units).keys()]).toEqual(reached);
  });
});
