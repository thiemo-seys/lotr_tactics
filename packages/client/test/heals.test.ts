// An ability's heals in the viewer (docs/viewer-spec.md section 5, Heals): the healer's circle of runes
// through its wind-up, a ribbon to each unit a heal step locked, arriving as it lands, and a bloom on
// each unit the landing heals, in place of the glow an ally reached gets; the bar filling and the healed
// part glowing (heals.ts, label-marks.ts); none of it for a heal that isn't an ability's. The fight is
// a real one, Elrond healing Boromir and Gimli as two Orcs strike them, and the test pins the events it
// relies on first, so a change in the sim fails there.

import { TICKS_PER_SECOND, UNITS, createCombat, type CastEvent, type HealEvent, type PlacedUnit } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { Effects } from '../src/effects.js';
import { HEAL_LOOKS } from '../src/heal-looks.js';
import { Heals, type HealCircle, type HealRibbon } from '../src/heals.js';
import { labelMarksInto, noMarks } from '../src/label-marks.js';
import { Playback } from '../src/playback.js';

const T = TICKS_PER_SECOND;

function placed(unitId: PlacedUnit['unitId'], col: number, row: number): PlacedUnit {
  return { unitId, star: 1, col, row, items: [] };
}

/** Elrond behind Boromir and Gimli, with Shagrat and Grishnákh across from them. */
function fight(): { p: Playback; fx: Effects } {
  const A = [placed('elrond', 3, 1), placed('boromir', 3, 3), placed('gimli', 2, 3)];
  const B = [placed('shagrat', 3, 3), placed('grishnakh', 4, 3)];
  const p = new Playback(createCombat({ seed: 1, stage: 2, teams: { A, B } }));
  p.playing = false;
  return { p, fx: new Effects(p) };
}

/** Steps to the first cast of `ability`, reading its tick's events, and returns it. */
function toCast(p: Playback, fx: Effects, ability: string): CastEvent {
  for (;;) {
    const cast = p.step().find((e): e is CastEvent => e.type === 'cast' && e.ability === ability);
    fx.update();
    if (cast !== undefined) return cast;
    if (p.combat.isOver()) throw new Error(`no ${ability}`);
  }
}

function stepTo(p: Playback, fx: Effects, tick: number): void {
  while (p.combat.tick < tick && !p.combat.isOver()) p.step();
  p.time = Math.max(p.time, tick);
  fx.update();
}

/** A fake owner, as effects.ts's: keeps the effect on its list. */
const own = <E extends { start: number; end: number }>(list: E[], effect: E): void => void list.push(effect);

describe("Elrond's heal", () => {
  it('draws his circle through the wind-up and a ribbon to each unit locked, arriving as the heal lands', () => {
    const { p, fx } = fight();
    const cast = toCast(p, fx, 'Healer of Rivendell');
    const aim = cast.aims.find((a) => a.side === 'ally')!;
    expect(aim.units.length).toBe(2);
    expect(fx.heals.circles).toEqual([expect.objectContaining({ unit: cast.unit, start: cast.tick, release: cast.releaseTick, end: cast.releaseTick + HEAL_LOOKS.circle.fade * T })]);
    for (const u of aim.units) {
      expect(fx.heals.ribbons).toContainEqual(expect.objectContaining({ unit: cast.unit, target: u.unit, land: u.landTick, start: Math.max(cast.tick, u.landTick - HEAL_LOOKS.ribbon.lead * T) }));
    }
    // One swings out each way.
    expect(new Set(fx.heals.ribbons.map((r) => r.side))).toEqual(new Set([1, -1]));
  });

  it('blooms on each unit the landing heals, in place of the glow an ally reached gets, and fills its bar', () => {
    const { p, fx } = fight();
    const cast = toCast(p, fx, 'Healer of Rivendell');
    const land = cast.aims.find((a) => a.side === 'ally')!.units[0]!.landTick;
    stepTo(p, fx, land);
    const heals = p.combat.events.filter((e): e is HealEvent => e.type === 'heal' && e.source === cast.unit && e.tick === land);
    expect(heals.length).toBeGreaterThan(0);
    for (const h of heals) {
      expect(fx.heals.blooms).toContainEqual(expect.objectContaining({ unit: h.target, start: land, amount: h.amount }));
      expect(fx.glows.some((g) => g.unit === h.target && g.start === land)).toBe(false);
      // Its bar holds the heal back as it lands, and has shown all of it once it has filled.
      expect(fx.heals.healHeld(h.target, land)).toBe(h.amount);
      expect(labelMarksInto(noMarks(), fx, h.target, 'A')).toMatchObject({ healHeld: h.amount, healed: h.amount });
      expect(fx.heals.healHeld(h.target, land + HEAL_LOOKS.bar.fill * T)).toBe(0);
    }
  });
});

describe('heals', () => {
  const elrond = UNITS.elrond.ability;
  const aragorn = UNITS.aragorn.ability;
  const castOf = (aims: CastEvent['aims'], tick = 100, release = 112): CastEvent => ({ type: 'cast', tick, unit: 0, ability: 'x', releaseTick: release, readyTick: release, aims });
  const allyAim = (step: number, units: { unit: number; landTick: number }[]): CastEvent['aims'][number] => ({ step, select: 'lowestHealthPctAllies', side: 'ally', delivery: 'strike', units, hexes: [], hits: 1, hitGap: 0, centre: null });
  const heal = (tick: number, target: number, amount = 300, source = 0, gift: HealEvent['gift'] = null): HealEvent => ({ type: 'heal', tick, source, target, amount, gift });

  it('come only from a step that heals allies', () => {
    const h = new Heals();
    // Aragorn's Andúril strikes its target, then heals the two allies with the lowest Health %.
    h.cast(castOf([{ ...allyAim(0, [{ unit: 5, landTick: 112 }]), side: 'enemy' }, allyAim(1, [{ unit: 1, landTick: 112 }, { unit: 2, landTick: 112 }])]), aragorn, own);
    expect(h.ribbons.map((r) => r.target)).toEqual([1, 2]);
    expect(h.circles).toHaveLength(1);
    // A cast without a heal, or of no ability, has none of it.
    const none = new Heals();
    none.cast(castOf([allyAim(0, [{ unit: 1, landTick: 112 }])]), UNITS.gandalf.ability, own);
    none.cast(castOf([allyAim(0, [{ unit: 1, landTick: 112 }])]), null, own);
    expect(none.ribbons).toHaveLength(0);
    expect(none.circles).toHaveLength(0);
  });

  it('bloom only for a landing a ribbon was coming to, not a heal from a trait, an item or a Gift', () => {
    const h = new Heals();
    h.cast(castOf([allyAim(0, [{ unit: 1, landTick: 112 }])]), elrond, own);
    expect(h.heal(heal(112, 1), false)).toBe(false);
    expect(h.heal(heal(112, 1, 300, 0, 'hands-of-the-king'), true)).toBe(false);
    expect(h.heal(heal(112, 2), true)).toBe(false);
    expect(h.heal(heal(113, 1), true)).toBe(false);
    expect(h.blooms).toHaveLength(0);
    expect(h.heal(heal(112, 1), true)).toBe(true);
    expect(h.bloomed(1, 112)).toBe(true);
    expect(h.bloomed(1, 113)).toBe(false);
  });

  it("grow the circle through the wind-up and fade it after, or as an interrupt drops it", () => {
    const h = new Heals();
    const circle: HealCircle = { start: 100, end: 112 + HEAL_LOOKS.circle.fade * T, unit: 0, release: 112, dropped: null };
    expect(h.circleStrength(circle, 100)).toBe(0);
    expect(h.circleStrength(circle, 106)).toBeCloseTo(0.5);
    expect(h.circleStrength(circle, 112)).toBe(1);
    expect(h.circleStrength(circle, circle.end - 1)).toBeLessThan(0.1);
    const dropped: HealCircle = { ...circle, dropped: 106, end: 110 };
    expect(h.circleStrength(dropped, 108)).toBeLessThan(h.circleStrength(circle, 108) * 0.6);
    expect(h.circleStrength(dropped, 110)).toBe(0);
  });

  it('send each ribbon out from the hand and in as the heal lands, its tail following', () => {
    const h = new Heals();
    const ribbon: HealRibbon = { start: 106, end: 112 + HEAL_LOOKS.ribbon.tail * T, unit: 0, target: 1, land: 112, side: 1 };
    const state = { tail: 0, head: 0 };
    expect(h.ribbonInto(state, ribbon, 106)).toEqual({ tail: 0, head: 0 });
    expect(h.ribbonInto(state, ribbon, 109).head).toBeCloseTo(0.5);
    expect(h.ribbonInto(state, ribbon, 112).head).toBe(1);
    expect(state.tail).toBeGreaterThan(0);
    expect(h.ribbonInto(state, ribbon, ribbon.end).tail).toBe(1);
  });

  it('fill the bar over a moment, the healed part glowing as it does', () => {
    const h = new Heals();
    h.cast(castOf([allyAim(0, [{ unit: 1, landTick: 112 }])]), elrond, own);
    h.heal(heal(112, 1, 300), true);
    const fill = HEAL_LOOKS.bar.fill * T;
    expect(h.healHeld(1, 111)).toBe(0);
    expect(h.healHeld(1, 112)).toBe(300);
    expect(h.healHeld(1, 112 + fill / 2)).toBeGreaterThan(0);
    expect(h.healHeld(1, 112 + fill / 2)).toBeLessThan(150);
    expect(h.healHeld(1, 112 + fill)).toBe(0);
    const glow = { amount: 0, strength: 0 };
    expect(h.healedInto(glow, 1, 114)).toMatchObject({ amount: 300 });
    expect(glow.strength).toBeGreaterThan(0);
    expect(h.healedInto(glow, 1, 112 + HEAL_LOOKS.bar.glow * T).strength).toBe(0);
    expect(h.healedInto(glow, 2, 114).amount).toBe(0);
  });

  it('keep the bloom in and out at its strength, and drop what has ended', () => {
    const h = new Heals();
    h.cast(castOf([allyAim(0, [{ unit: 1, landTick: 112 }])]), elrond, own);
    h.heal(heal(112, 1), true);
    const bloom = h.blooms[0]!;
    expect(h.bloomStrength(bloom, 112)).toBe(0);
    expect(h.bloomStrength(bloom, 112 + HEAL_LOOKS.bloom.in * T)).toBe(1);
    expect(h.bloomStrength(bloom, bloom.end)).toBe(0);
    h.prune(bloom.end, true);
    expect(h.still).toBe(true);
    expect(h.blooms).toHaveLength(0);
    expect(h.ribbons).toHaveLength(0);
    expect(h.circles).toHaveLength(0);
  });
});
