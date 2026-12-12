// Iron skin (docs/viewer-spec.md section 5, Statuses, Iron skin): a unit immune to stuns has iron
// plates close up it, a stun bouncing off them flares them, and they peel away as it ends. The sim
// emits nothing for a stun the immunity blocks, so a bounce is read off the cast with a stun. The
// fights are real ones: Beregond and Bilbo against Uglúk alone on seed 1, where Uglúk's Bred for war
// makes him immune from 149 to 239 and Bilbo's Riddles in the Dark lands on him at 181; and with
// Gandalf against Uglúk and Lurtz, where Beregond's Shield bash stuns Uglúk at 168, before his Bred for
// war. The tests pin the events they rely on first. The rest use a playback of their own.

import { TICKS_PER_SECOND, createCombat, type CastEvent, type CombatEvent, type PlacedUnit, type StatusEvent } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { Effects } from '../src/effects.js';
import { IRON_LOOKS } from '../src/iron-looks.js';
import { Irons, type IronState } from '../src/irons.js';
import { Playback } from '../src/playback.js';

const T = TICKS_PER_SECOND;
const tail = IRON_LOOKS.fall.seconds * T;
const fresh = (): IronState => ({ strength: 0, sweep: -9, flash: 0, age: 0, left: 0 });
const placed = (unitId: PlacedUnit['unitId'], col: number, row: number): PlacedUnit => ({ unitId, star: 1, col, row, items: [] });

/** A playback with only what Irons reads of one: the units' ids, deaths by unit, the fight's end and its tick. */
function fake(unitIds: string[], deaths: Record<number, number> = {}): { playback: Playback; end(tick: number): void; at(tick: number): void } {
  const stub = {
    ended: null as { tick: number } | null,
    combat: { tick: 0, state: { units: unitIds.map((unitId) => ({ unitId })) } },
    history: (unit: number) => ({ death: deaths[unit] ?? null }),
  };
  return { playback: stub as unknown as Playback, end: (tick) => (stub.ended = { tick }), at: (tick) => (stub.combat.tick = tick) };
}

const immune = (tick: number, target: number, expiresTick: number): StatusEvent =>
  ({ type: 'status', tick, source: target, target, status: 'stunImmune', stat: null, value: null, expiresTick, trait: null });
/** Beregond's Shield bash, a strike on `target` that damages and stuns, landing on `land`. */
const bash = (tick: number, unit: number, target: number, land: number): CastEvent => ({
  type: 'cast', tick, unit, ability: 'Shield bash', releaseTick: land, readyTick: land + 3,
  aims: [{ step: 0, select: 'target', side: 'enemy', delivery: 'strike', units: [{ unit: target, landTick: land }], hexes: [], hits: 1, hitGap: 0, centre: null }],
});
const hit = (tick: number, source: number, target: number): CombatEvent =>
  ({ type: 'damage', tick, source, target, amount: 100, absorbed: 0, damageType: 'physical', crit: false, kind: 'ability', savedBy: null, poison: false });

describe('an iron skin', () => {
  it('closes up the unit from the feet as it comes, holds, and peels away down it as it ends', () => {
    const irons = new Irons(fake(['ugluk']).playback);
    irons.event(immune(100, 0, 190));
    const [skin] = irons.skins;
    expect(skin).toMatchObject({ start: 100, until: 190, end: 190 + tail, unit: 0 });
    const s = irons.ironInto(fresh(), skin!, 100);
    expect(s).toMatchObject({ strength: 0, sweep: -0.1, flash: 0 });
    irons.ironInto(s, skin!, 100 + (IRON_LOOKS.close / 2) * T);
    expect(s.sweep).toBeCloseTo(0.8);
    irons.ironInto(s, skin!, 150);
    expect(s).toMatchObject({ strength: 1, sweep: -9, flash: 0 });
    irons.ironInto(s, skin!, 190 - (IRON_LOOKS.peel / 2) * T);
    expect(s.sweep).toBeCloseTo(0.7);
    expect(s.strength).toBeGreaterThan(0);
    expect(s.strength).toBeLessThan(1);
    irons.ironInto(s, skin!, 190);
    expect(s).toMatchObject({ strength: 0, sweep: -9 });
  });

  it('is extended by stun immunity that comes while it lasts, and ends as its unit dies or the fight ends', () => {
    const { playback, end } = fake(['ugluk', 'lurtz', 'gorbag'], { 1: 120, 2: 90 });
    const irons = new Irons(playback);
    irons.event(immune(100, 0, 160));
    irons.event(immune(140, 0, 200));
    irons.event(immune(100, 1, 160));
    irons.event(immune(100, 2, 160));
    expect(irons.skins.map((s) => [s.unit, s.until])).toEqual([[0, 200], [1, 160]]);
    end(150);
    irons.prune(110, false);
    expect(irons.skins.map((s) => [s.unit, s.until, s.end])).toEqual([[0, 150, 150 + tail], [1, 120, 120 + tail]]);
  });

  it('shows a skin that comes as the last one peels away, rather than the one peeling', () => {
    const irons = new Irons(fake(['ugluk']).playback);
    irons.event(immune(100, 0, 190));
    irons.event(immune(195, 0, 290));
    expect(irons.skins).toHaveLength(2);
    expect(irons.at(0, 196)?.start).toBe(195);
    expect(irons.at(0, 150)?.start).toBe(100);
    expect(irons.ironInto(fresh(), irons.at(0, 250)!, 250).strength).toBe(1);
  });

  it('with reduced motion, neither closes, peels nor runs a band of light up it', () => {
    const irons = new Irons(fake(['ugluk']).playback);
    irons.event(immune(100, 0, 190));
    irons.prune(100, true);
    expect(irons.ironInto(fresh(), irons.skins[0]!, 101).sweep).toBe(-9);
    expect(irons.ironInto(fresh(), irons.skins[0]!, 189).sweep).toBe(-9);
  });
});

describe('a stun bouncing off', () => {
  it("is a hit of a cast with a stun on a unit in its iron skin, once, flaring the skin; an interrupted cast's never comes", () => {
    const { playback, at } = fake(['ugluk', 'beregond', 'beregond']);
    const irons = new Irons(playback);
    irons.event(immune(100, 0, 190));
    irons.event(bash(140, 1, 0, 152));
    irons.event(hit(152, 1, 0));
    irons.event(hit(152, 1, 0));
    expect(irons.bounces).toMatchObject([{ start: 152, unit: 0, source: 1 }]);
    expect(irons.ironInto(fresh(), irons.skins[0]!, 152 + 0.05 * T).flash).toBeGreaterThan(0.5);
    // A hit off its landing tick, or on a unit with no skin, is no bounce.
    irons.event(hit(153, 1, 0));
    irons.event(bash(160, 2, 1, 172));
    irons.event(hit(172, 2, 1));
    // An interrupted cast lands nothing.
    irons.event(bash(170, 2, 0, 182));
    irons.event({ type: 'interrupt', tick: 175, unit: 2, source: 0 } as CombatEvent);
    irons.event(hit(182, 2, 0));
    expect(irons.bounces).toHaveLength(1);
    at(200);
    irons.prune(200, false);
    expect(irons.bounces).toEqual([]);
  });

  it("bounces off from a stun's poison with no damage, and from a stun over hexes as it lands on the unit's", () => {
    const { playback } = fake(['ugluk', 'shelob', 'gandalf']);
    const irons = new Irons(playback);
    irons.event(immune(100, 0, 190));
    // Sting of Shelob stuns and poisons, and deals no damage as it lands.
    irons.event({
      type: 'cast', tick: 120, unit: 1, ability: 'Sting of Shelob', releaseTick: 135, readyTick: 138,
      aims: [{ step: 0, select: 'target', side: 'enemy', delivery: 'strike', units: [{ unit: 0, landTick: 135 }], hexes: [], hits: 1, hitGap: 0, centre: null }],
    });
    irons.event({ type: 'status', tick: 135, source: 1, target: 0, status: 'poison', stat: null, value: 40, expiresTick: 255, trait: null });
    // You shall not pass stuns an area: its aim is hexes, and its damage lands on those standing on them.
    irons.event({
      type: 'cast', tick: 140, unit: 2, ability: 'You shall not pass', releaseTick: 158, readyTick: 161,
      aims: [{ step: 0, select: 'area', side: 'enemy', delivery: 'strike', units: [], hexes: [{ hex: { q: 2, r: 2 }, landTick: 158 }, { hex: { q: 3, r: 2 }, landTick: 158 }], hits: 1, hitGap: 0, centre: { q: 2, r: 2 } }],
    });
    irons.event(hit(158, 2, 0));
    expect(irons.bounces).toMatchObject([{ start: 135, unit: 0, source: 1 }, { start: 158, unit: 0, source: 2 }]);
  });

  /** Plays `teams` on seed 1, gathering each bounce and the stun immunity and stun events. */
  function play(A: PlacedUnit[], B: PlacedUnit[]): { bounces: string[]; statuses: (number | null | string)[][] } {
    const p = new Playback(createCombat({ seed: 1, stage: 2, teams: { A, B } }));
    p.playing = false;
    const fx = new Effects(p);
    const bounces: string[] = [];
    while (!p.combat.isOver()) {
      p.step();
      fx.update();
      for (const b of fx.irons.bounces) if (!bounces.includes(`${b.start}:${b.source}>${b.unit}`)) bounces.push(`${b.start}:${b.source}>${b.unit}`);
    }
    const statuses = p.combat.events
      .filter((e): e is StatusEvent => e.type === 'status' && (e.status === 'stunImmune' || e.status === 'stun'))
      .map((e) => [e.tick, e.status, e.target, e.expiresTick]);
    return { bounces, statuses };
  }

  it("shows as Bilbo's Riddles in the Dark lands on Uglúk in his Bred for war, and not where a stun takes hold", () => {
    const immuneFight = play([placed('beregond', 3, 3), placed('bilbo', 4, 3)], [placed('ugluk', 3, 3)]);
    expect(immuneFight.statuses).toEqual([[149, 'stunImmune', 2, 239]]);
    expect(immuneFight.bounces).toEqual(['181:1>2']);
    const stunned = play([placed('beregond', 3, 3), placed('gandalf', 3, 0)], [placed('ugluk', 3, 3), placed('lurtz', 4, 3)]);
    expect(stunned.statuses[0]).toEqual([168, 'stun', 2, 198]);
    expect(stunned.bounces).toEqual([]);
  });
});
