// Buffs, slows and reductions as living auras (docs/viewer-spec.md section 5, Statuses, Living auras):
// each comes in as its status lands, with a flash, and goes before its end; a slow's frost draws back
// as it goes; their motes and flakes loop while they last and none starts as one ends; the band of
// light runs up a buffed unit's skin, and not under reduced motion. Effects records them as its status
// rings (effects.test.ts); the fight here is a real one, Merry's Barrow-blade, Sharku's Warg bite
// and Éowyn's Shieldmaiden, and the test pins the events it relies on first.

import { TICKS_PER_SECOND, createCombat, type PlacedUnit, type StatusEvent } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { AURA_LOOKS } from '../src/aura-looks.js';
import { auraInto, cycleInto, sweepAt, type AuraState, type CycleState } from '../src/auras.js';
import type { StatusRing } from '../src/effect-types.js';
import { Effects } from '../src/effects.js';
import { Playback } from '../src/playback.js';

const T = TICKS_PER_SECOND;
const state = (): AuraState => ({ strength: 0, landed: 0, age: 0, spread: 0, ending: 0 });
const ring = (kind: StatusRing['kind'], start: number, end: number): StatusRing => ({ start, end, unit: 0, kind, colour: 0xffc94d });

function placed(unitId: PlacedUnit['unitId'], col: number, row: number): PlacedUnit {
  return { unitId, star: 1, col, row, items: [] };
}

describe('an aura', () => {
  it('comes in as its status lands, with a flash, and goes before its end', () => {
    const r = ring('buff', 300, 300 + 4 * T);
    const out = state();
    expect(auraInto(out, r, r.start - 1)).toBe(false);
    expect(auraInto(out, r, r.start + 0.5)).toBe(true);
    expect(out.strength).toBeLessThan(0.2);
    expect(out.landed).toBeGreaterThan(0);
    expect(auraInto(out, r, r.start + AURA_LOOKS.in * T)).toBe(true);
    expect(out.strength).toBeCloseTo(1);
    // Halfway, it is whole and its flash is over.
    auraInto(out, r, r.start + 2 * T);
    expect(out).toMatchObject({ strength: 1, landed: 0, ending: 0, spread: 1 });
    // It goes over its last AURA_LOOKS.out, and is gone at its end.
    auraInto(out, r, r.end - (AURA_LOOKS.out / 2) * T);
    expect(out.ending).toBeCloseTo(0.5);
    expect(out.strength).toBeGreaterThan(0);
    expect(out.strength).toBeLessThan(1);
    expect(auraInto(out, r, r.end)).toBe(false);
  });

  it("draws a slow's frost back as it goes, and leaves a buff's runes and a reduction's cracks open", () => {
    const out = state();
    const late = (r: StatusRing): number => (auraInto(out, r, r.end - 2) ? out.spread : -1);
    expect(late(ring('slow', 0, 3 * T))).toBeLessThan(0.5);
    expect(late(ring('buff', 0, 3 * T))).toBe(1);
    expect(late(ring('reduce', 0, 3 * T))).toBe(1);
  });

  it('goes over half of itself when it is shorter than coming and going', () => {
    const r = ring('reduce', 0, 6);
    const out = state();
    expect(auraInto(out, r, 3)).toBe(true);
    expect(out.ending).toBeCloseTo(0);
    auraInto(out, r, 5.9);
    expect(out.ending).toBeGreaterThan(0.9);
  });
});

describe("an aura's looping pieces", () => {
  it("loop from the aura's start, each starting where the last ends, and none starts in the aura's last 0.1 s", () => {
    const r = ring('buff', 0, 3 * T);
    const out: CycleState = { x: 0, n: 0 };
    expect(cycleInto(out, r, 0.2 * T, 1, 0.3)).toBe(false);
    expect(cycleInto(out, r, 0.8 * T, 1, 0.3)).toBe(true);
    expect(out).toMatchObject({ n: 0 });
    expect(out.x).toBeCloseTo(0.5);
    expect(cycleInto(out, r, 1.55 * T, 1, 0.3)).toBe(true);
    expect(out.n).toBe(1);
    expect(out.x).toBeCloseTo(0.25);
    // One that would start at 2.95 s, in the last 0.1 s, doesn't; the one before runs to its end.
    expect(cycleInto(out, r, 2.96 * T, 1, 0.95)).toBe(false);
    expect(cycleInto(out, r, 2.9 * T, 1, 0.95)).toBe(true);
    expect(out.n).toBe(1);
  });
});

describe("a buffed unit's skin", () => {
  it('has a band of light running up it, again each AURA_LOOKS.buff.sweep, but not under reduced motion or on another kind', () => {
    const r = ring('buff', 0, 6 * T);
    const sweep = AURA_LOOKS.buff.sweep * T;
    expect(sweepAt(r, 0.25 * sweep, false)).toBeGreaterThan(sweepAt(r, 0.1 * sweep, false));
    expect(sweepAt(r, sweep + 0.1 * sweep, false)).toBeCloseTo(sweepAt(r, 0.1 * sweep, false));
    expect(sweepAt(r, 0.25 * sweep, true)).toBe(-9);
    expect(sweepAt(ring('slow', 0, 6 * T), 0.25 * sweep, false)).toBe(-9);
  });
});

describe('the auras of a fight', () => {
  it("are Effects' status rings: a reduction on Sharku, a slow on Merry and a buff on Éowyn, each to its status's end", () => {
    const A = [placed('eowyn', 2, 3), placed('merry', 3, 3)];
    const B = [placed('sharku', 3, 3), placed('grishnakh', 2, 3)];
    const p = new Playback(createCombat({ seed: 3, stage: 2, teams: { A, B } }));
    p.playing = false;
    const fx = new Effects(p);
    const seen = new Set<string>();
    while (!p.combat.isOver() && p.combat.tick < 200) {
      const events = p.step().filter((e): e is StatusEvent => e.type === 'status' && e.expiresTick !== null && (e.status === 'buff' || e.status === 'slow' || e.status === 'reduce'));
      fx.update();
      for (const e of events) {
        const r = fx.statusRings.find((x) => x.unit === e.target && x.kind === e.status && x.start <= e.tick && x.end >= e.tick);
        expect(r).toBeDefined();
        expect(auraInto(state(), r!, e.tick + 0.5)).toBe(true);
        seen.add(`${p.combat.state.units[e.target]!.unitId} ${e.status}`);
      }
    }
    expect(seen).toEqual(new Set(['sharku reduce', 'merry slow', 'eowyn buff']));
  });
});
