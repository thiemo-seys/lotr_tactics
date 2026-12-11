// Lifesteal in the viewer (docs/viewer-spec.md section 5, Lifesteal): a ribbon from the unit struck to
// the drinker for each hit that heals the unit that dealt it, its bar holding the heal back until the
// ribbon arrives; for an ability's bites, the hunger at the drinker's feet, fed by each, in place of the
// glow an ally reached gets; none of it for a heal to itself that isn't lifesteal. The fight is a real
// one, Gollum biting Shagrat and Boromir with Glamdring beside him, and the test pins the events it
// relies on first, so a change in the sim fails there. The rest are made up, to reach cases it lacks.

import { TICKS_PER_SECOND, createCombat, type CastEvent, type CombatEvent, type DamageEvent, type HealEvent, type PlacedUnit } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { Effects } from '../src/effects.js';
import { labelMarksInto, noMarks } from '../src/label-marks.js';
import { Lifesteal, type HungerState, type Sip, type SipState } from '../src/lifesteal.js';
import { LIFESTEAL_LOOKS } from '../src/lifesteal-looks.js';
import { Playback } from '../src/playback.js';

const T = TICKS_PER_SECOND;
const travel = LIFESTEAL_LOOKS.ribbon.travel * T;

function placed(unitId: PlacedUnit['unitId'], col: number, row: number, items: PlacedUnit['items'] = []): PlacedUnit {
  return { unitId, star: 1, col, row, items };
}

/** Gollum beside Boromir, who holds Glamdring, with Shagrat and Grishnákh across from them. */
function fight(): { p: Playback; fx: Effects } {
  const A = [placed('gollum', 3, 3), placed('boromir', 2, 3, ['glamdring'])];
  const B = [placed('shagrat', 3, 3), placed('grishnakh', 4, 3)];
  const p = new Playback(createCombat({ seed: 1, stage: 2, teams: { A, B } }));
  p.playing = false;
  return { p, fx: new Effects(p) };
}

function stepTo(p: Playback, fx: Effects, tick: number): void {
  while (p.combat.tick < tick && !p.combat.isOver()) p.step();
  p.time = Math.max(p.time, tick);
  fx.update();
}

/** Gollum's first My precious, and the ticks of its three bites: each a `damage` from him then a `heal` of him. */
function bites(p: Playback, fx: Effects): { cast: CastEvent; ticks: number[]; heals: HealEvent[] } {
  let cast: CastEvent | undefined;
  while (cast === undefined) {
    if (p.combat.isOver()) throw new Error('no My precious');
    cast = p.step().find((e): e is CastEvent => e.type === 'cast' && e.ability === 'My precious');
  }
  stepTo(p, fx, cast.releaseTick + 10);
  const { events } = p.combat;
  const heals = events.filter((e): e is HealEvent => e.type === 'heal' && e.source === cast.unit && e.target === cast.unit && e.tick >= cast.releaseTick);
  const ticks = heals.map((h) => h.tick);
  for (const tick of ticks) expect(events).toContainEqual(expect.objectContaining({ type: 'damage', source: cast.unit, tick, kind: 'ability' }));
  return { cast, ticks, heals };
}

describe("Gollum's My precious", () => {
  it('sends a ribbon from the unit bitten to Gollum for each bite, swinging out each way in turn', () => {
    const { p, fx } = fight();
    const { cast, ticks, heals } = bites(p, fx);
    expect(ticks.length).toBe(3);
    const victim = p.combat.events.find((e): e is DamageEvent => e.type === 'damage' && e.source === cast.unit && e.tick === ticks[0])!.target;
    const sips = fx.lifesteal.sips.filter((s) => s.unit === cast.unit);
    expect(sips).toEqual(ticks.map((tick, i) => expect.objectContaining({ start: tick, arrive: tick + travel, from: victim, amount: heals[i]!.amount, bite: true })));
    expect(sips.map((s) => s.side)).toEqual([sips[0]!.side, -sips[0]!.side, sips[0]!.side]);
  });

  it('feeds one hunger at his feet with each bite, lingering after the last', () => {
    const { p, fx } = fight();
    const { cast, ticks } = bites(p, fx);
    const arrivals = ticks.map((t) => t + travel);
    expect(fx.lifesteal.hungers).toEqual([expect.objectContaining({ unit: cast.unit, arrivals, end: arrivals[2]! + LIFESTEAL_LOOKS.hunger.linger * T })]);
    const hunger = fx.lifesteal.hungers[0]!;
    const out: HungerState = { strength: 0, fed: 0, pulse: 0 };
    expect(fx.lifesteal.hungerInto(out, hunger, hunger.start - 1).strength).toBe(0);
    const fed = arrivals.map((a) => fx.lifesteal.hungerInto(out, hunger, a + 0.5).fed);
    expect(fed).toEqual([1 / 3, 2 / 3, 1]);
    expect(fx.lifesteal.hungerInto(out, hunger, arrivals[0]! + 0.5).pulse).toBeGreaterThan(0);
    expect(fx.lifesteal.hungerInto(out, hunger, hunger.end).strength).toBe(0);
  });

  it("takes the place of the glow an ally reached gets as the bite lands, and doesn't mark the unit bitten", () => {
    const { p, fx } = fight();
    const { cast, ticks } = bites(p, fx);
    for (const tick of ticks) {
      expect(fx.lifesteal.bit(cast.unit, tick)).toBe(true);
      expect(fx.glows.some((g) => g.unit === cast.unit && g.start === tick && g.size === 1.6)).toBe(false);
    }
    const victim = fx.lifesteal.sips[fx.lifesteal.sips.length - 1]!.from;
    expect(fx.lifesteal.bit(victim, ticks[0]!)).toBe(false);
  });

  it("holds each bite back from Gollum's bar until its ribbon arrives, then fills it", () => {
    const { p, fx } = fight();
    const { cast } = bites(p, fx);
    const [first, , last] = fx.lifesteal.sips.filter((s) => s.unit === cast.unit) as [Sip, Sip, Sip];
    const fill = LIFESTEAL_LOOKS.ribbon.fill * T;
    expect(fx.lifesteal.healHeld(cast.unit, first.start - 0.5)).toBe(0);
    // Before the second bite, only the first is held, all of it until it arrives.
    expect(fx.lifesteal.healHeld(cast.unit, first.start + 0.5)).toBeCloseTo(first.amount);
    // As the last arrives, it is held whole and the first has filled the bar.
    const atLast = fx.lifesteal.healHeld(cast.unit, last.arrive);
    expect(atLast).toBeGreaterThanOrEqual(last.amount);
    expect(fx.lifesteal.healHeld(cast.unit, last.arrive + fill)).toBe(0);
    // The label's marks hold it back too.
    p.time = last.arrive;
    expect(labelMarksInto(noMarks(), fx, cast.unit, 'A').healHeld).toBeCloseTo(atLast);
  });
});

describe("Glamdring's lifesteal", () => {
  it('sends a ribbon to its holder for each hit, as no bite and with no hunger', () => {
    const { p } = fight();
    while (!p.combat.isOver() && p.combat.tick < 300) p.step();
    const boromir = p.combat.state.units.findIndex((u) => u.unitId === 'boromir');
    const first = p.combat.events.find((e): e is HealEvent => e.type === 'heal' && e.source === boromir && e.target === boromir);
    expect(first).toBeDefined();
    const { p: p2, fx } = fight();
    stepTo(p2, fx, first!.tick);
    expect(fx.lifesteal.sips).toContainEqual(expect.objectContaining({ unit: boromir, start: first!.tick, amount: first!.amount, bite: false }));
    expect(fx.lifesteal.hungers.some((h) => h.unit === boromir)).toBe(false);
    expect(fx.lifesteal.bit(boromir, first!.tick)).toBe(false);
  });
});

/** A stand-in for Playback with only what Lifesteal reads: the events, the units and the display time. */
function stub(units: { unitId: string; items: string[] }[]): { playback: Playback; events: CombatEvent[] } {
  const events: CombatEvent[] = [];
  const playback = { time: 0, combat: { events, state: { units } } } as unknown as Playback;
  return { playback, events };
}

const damage = (tick: number, source: number, target: number, kind: DamageEvent['kind']): DamageEvent => ({
  type: 'damage',
  tick,
  source,
  target,
  amount: 100,
  absorbed: 0,
  damageType: 'physical',
  crit: false,
  kind,
  savedBy: null,
  poison: false,
});
const heal = (tick: number, unit: number, gift: HealEvent['gift'] = null): HealEvent => ({ type: 'heal', tick, source: unit, target: unit, amount: 40, gift });

describe('what counts as lifesteal', () => {
  it("leaves alone a unit's heal of itself that isn't from the hit it just dealt", () => {
    const { playback, events } = stub([
      { unitId: 'gollum', items: [] },
      { unitId: 'shagrat', items: [] },
      { unitId: 'boromir', items: ['glamdring'] },
    ]);
    const lifesteal = new Lifesteal(playback);
    // A heal on a later tick than its damage, as regeneration's would be.
    events.push(damage(10, 0, 1, 'ability'), heal(11, 0));
    // A Gift's heal on the tick it dealt damage.
    events.push(damage(20, 2, 1, 'attack'), heal(20, 2, 'hands-of-the-king'));
    // A unit that can't drink, healed on the tick it dealt damage.
    events.push(damage(30, 1, 0, 'attack'), heal(30, 1));
    lifesteal.update(false);
    expect(lifesteal.sips).toEqual([]);
    expect(lifesteal.hungers).toEqual([]);
  });

  it("draws a basic attack's lifesteal from an item, and only an ability's as a bite", () => {
    const { playback, events } = stub([
      { unitId: 'gollum', items: ['glamdring'] },
      { unitId: 'shagrat', items: [] },
    ]);
    const lifesteal = new Lifesteal(playback);
    events.push(damage(10, 0, 1, 'attack'), heal(10, 0), damage(20, 0, 1, 'ability'), heal(20, 0));
    lifesteal.update(false);
    expect(lifesteal.sips.map((s) => [s.start, s.bite])).toEqual([
      [10, false],
      [20, true],
    ]);
    expect(lifesteal.hungers.map((h) => h.arrivals)).toEqual([[20 + travel]]);
  });

  it("draws an item's heal on an ability's hit, after the ability's own, as no bite", () => {
    const { playback, events } = stub([
      { unitId: 'gollum', items: ['glamdring'] },
      { unitId: 'shagrat', items: [] },
    ]);
    const lifesteal = new Lifesteal(playback);
    events.push(damage(10, 0, 1, 'ability'), heal(10, 0), heal(10, 0));
    lifesteal.update(false);
    expect(lifesteal.sips.map((s) => s.bite)).toEqual([true, false]);
    expect(lifesteal.hungers.map((h) => h.arrivals.length)).toEqual([1]);
  });

  it('starts a new hunger once the last has gone, and drops what has ended', () => {
    const { playback, events } = stub([
      { unitId: 'gollum', items: [] },
      { unitId: 'shagrat', items: [] },
    ]);
    const lifesteal = new Lifesteal(playback);
    events.push(damage(10, 0, 1, 'ability'), heal(10, 0));
    lifesteal.update(false);
    const first = lifesteal.hungers[0]!;
    const late = first.end + 5;
    events.push(damage(late, 0, 1, 'ability'), heal(late, 0));
    lifesteal.update(false);
    expect(lifesteal.hungers.length).toBe(2);
    (playback as { time: number }).time = late + 100;
    lifesteal.update(true);
    expect(lifesteal.still).toBe(true);
    expect(lifesteal.sips).toEqual([]);
    expect(lifesteal.hungers).toEqual([]);
  });

  it("draws a sip's ribbon leaving the unit struck as the hit lands and reaching the drinker as it arrives", () => {
    const { playback, events } = stub([
      { unitId: 'gollum', items: [] },
      { unitId: 'shagrat', items: [] },
    ]);
    const lifesteal = new Lifesteal(playback);
    events.push(damage(10, 0, 1, 'ability'), heal(10, 0));
    lifesteal.update(false);
    const sip = lifesteal.sips[0]!;
    const out: SipState = { tail: 0, head: 0 };
    expect(lifesteal.sipInto(out, sip, sip.start).head).toBe(0);
    expect(lifesteal.sipInto(out, sip, sip.arrive).head).toBe(1);
    expect(lifesteal.sipInto(out, sip, sip.end).tail).toBe(1);
  });
});
