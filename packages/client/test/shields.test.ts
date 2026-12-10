// Shields in a fight: the aegis round a shielded unit, its wear, blows, breaking and the column of
// light (docs/viewer-spec.md section 5, Shields).

import { TICKS_PER_SECOND, type DamageEvent, type ShieldEvent } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { SHIELD_LOOKS } from '../src/shield-looks.js';
import { Shields, type AegisState } from '../src/shields.js';

const T = TICKS_PER_SECOND;

function shield(tick: number, target: number, amount: number, expiresTick: number, gift: ShieldEvent['gift'] = null): ShieldEvent {
  return { type: 'shield', tick, source: 9, target, amount, expiresTick, gift };
}

function damage(tick: number, target: number, amount: number, absorbed: number, source = 4): DamageEvent {
  return { type: 'damage', tick, source, target, amount, absorbed, damageType: 'physical', crit: false, kind: 'attack', savedBy: null, poison: false };
}

const state = (): AegisState => ({ size: 0, strength: 0, crack: 0, left: 0 });

describe('the aegis', () => {
  it('lasts from a shield until it expires, and a new shield pops it again and makes it last to the later one', () => {
    const s = new Shields();
    s.shield(shield(10, 1, 100, 100), true);
    s.shield(shield(40, 1, 50, 160), false);
    expect(s.aegises).toHaveLength(1);
    expect(s.aegises[0]).toMatchObject({ unit: 1, start: 10, end: 160, pop: 40, broke: false });
  });

  it('wears with what its shields absorb, as a share of what the pool held', () => {
    const s = new Shields();
    s.shield(shield(0, 1, 100, 300), false);
    s.damage(damage(10, 1, 25, 25));
    s.damage(damage(20, 1, 50, 50));
    const aegis = s.aegises[0]!;
    expect(s.leftAt(aegis, 5)).toBe(1);
    expect(s.leftAt(aegis, 10)).toBeCloseTo(0.75);
    expect(s.leftAt(aegis, 25)).toBeCloseTo(0.25);
    expect(aegis.blows).toEqual([10, 4, 20, 4]);
    expect(s.blows).toHaveLength(2);
    expect(s.breaks).toHaveLength(0);
  });

  it('dims and cracks as it wears', () => {
    const s = new Shields();
    s.shield(shield(0, 1, 100, 300), false);
    const fresh = s.aegisInto(state(), s.aegises[0]!, 60);
    s.damage(damage(70, 1, 80, 80));
    const worn = s.aegisInto(state(), s.aegises[0]!, 80);
    expect(fresh.crack).toBe(0);
    expect(worn.crack).toBeGreaterThan(0);
    expect(worn.strength).toBeLessThan(fresh.strength);
  });

  it('breaks when damage gets past it, or uses the last of its shields up', () => {
    const s = new Shields();
    s.shield(shield(0, 1, 100, 300), false);
    s.damage(damage(30, 1, 140, 100));
    expect(s.aegises[0]).toMatchObject({ end: 30, broke: true });
    expect(s.leftAt(s.aegises[0]!, 30)).toBe(0);
    expect(s.breaks).toEqual([expect.objectContaining({ unit: 1, start: 30 })]);

    s.shield(shield(40, 2, 60, 300), false);
    s.damage(damage(50, 2, 60, 60));
    expect(s.aegises[1]).toMatchObject({ unit: 2, end: 50, broke: true });
  });

  it('uses the earliest-expiring shield first, so one running out takes only what is left of it', () => {
    const s = new Shields();
    s.shield(shield(0, 1, 100, 200), false);
    s.shield(shield(0, 1, 100, 100), false);
    s.damage(damage(10, 1, 50, 50));
    // The shield expiring at 100 took the blow; once it goes, the other is whole, and the shell takes no more wear from it.
    s.damage(damage(110, 1, 50, 50));
    const aegis = s.aegises[0]!;
    expect(s.leftAt(aegis, 10)).toBeCloseTo(0.75);
    expect(s.leftAt(aegis, 110)).toBeCloseTo(0.25);
    expect(aegis.broke).toBe(false);
  });

  it('ignores damage nothing absorbed', () => {
    const s = new Shields();
    s.shield(shield(0, 1, 100, 300), false);
    s.damage(damage(10, 1, 50, 0));
    s.damage(damage(10, 3, 50, 20));
    expect(s.aegises[0]!.wear).toEqual([0, 1]);
    expect(s.blows).toHaveLength(0);
  });

  it('fades out with a unit that dies', () => {
    const s = new Shields();
    s.shield(shield(0, 1, 100, 300), false);
    s.death(1, 50);
    expect(s.aegises[0]!.end).toBe(50 + SHIELD_LOOKS.shell.fade * T);
  });

  it('pops in from small on its first shield, past its size and back', () => {
    const s = new Shields();
    s.shield(shield(0, 1, 100, 300), false);
    const aegis = s.aegises[0]!;
    const out = state();
    expect(s.aegisInto(out, aegis, 0).size).toBeCloseTo(SHIELD_LOOKS.shell.from);
    let most = 0;
    for (let t = 0; t <= SHIELD_LOOKS.shell.grow * T; t++) most = Math.max(most, s.aegisInto(out, aegis, t).size);
    expect(most).toBeGreaterThan(1);
    expect(s.aegisInto(out, aegis, SHIELD_LOOKS.shell.grow * T).size).toBe(1);
  });

  it('flickers when low, but not under reduced motion', () => {
    const s = new Shields();
    s.shield(shield(0, 1, 100, 900), false);
    s.damage(damage(30, 1, 90, 90));
    const aegis = s.aegises[0]!;
    const out = state();
    const strengths = new Set<number>();
    for (let t = 60; t < 90; t++) strengths.add(Math.round(s.aegisInto(out, aegis, t).strength * 1000));
    expect(strengths.size).toBeGreaterThan(1);
    s.prune(60, true);
    strengths.clear();
    for (let t = 60; t < 90; t++) strengths.add(Math.round(s.aegisInto(out, aegis, t).strength * 1000));
    expect(strengths.size).toBe(1);
  });
});

describe('the column of light', () => {
  it('drops only an ability shield on, not a Gift’s', () => {
    const s = new Shields();
    s.shield(shield(0, 1, 100, 300), true);
    s.shield(shield(0, 2, 100, 300), false);
    s.shield(shield(0, 3, 100, 300, 'light-of-valinor'), true);
    expect(s.landings.map((l) => l.unit)).toEqual([1]);
    expect(s.landings[0]!.end).toBe(SHIELD_LOOKS.land.seconds * T);
  });
});

describe('pruning', () => {
  it('drops what has ended and keeps what has not', () => {
    const s = new Shields();
    s.shield(shield(0, 1, 100, 60), true);
    s.shield(shield(0, 2, 100, 300), false);
    s.prune(100, false);
    expect(s.aegises.map((a) => a.unit)).toEqual([2]);
    expect(s.landings).toHaveLength(0);
  });
});
