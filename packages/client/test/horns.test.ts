// Horns (docs/viewer-spec.md section 5, Horns): a cast that rallies the allies round its caster, as a
// blast from the caster gathering through the wind-up and bursting out over the hexes it reaches as it
// sounds, a column of light on each ally its rally reaches and a chain to each enemy it taunts, each
// as the blast gets to it, in place of the wave, shockwave and glows Effects draws for another cast.
// The fight is a real one, the tanks against the mixed board on seed 1, where Boromir (id 4) casts
// Horn of Gondor on 202 to sound on 214, and the test pins the events it relies on first.

import { TICKS_PER_SECOND, createCombat, type CastEvent, type CombatEvent } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { fightBoards } from '../src/boards.js';
import { Effects } from '../src/effects.js';
import { HORN_LOOKS } from '../src/horn-looks.js';
import { Horns, passesAfter, type BlastState, type HornBlast } from '../src/horns.js';
import { HEX_REACH, HEX_SPACING, hexToWorld } from '../src/layout.js';
import { ABILITY_LOOKS } from '../src/look.js';
import { Playback } from '../src/playback.js';

const T = TICKS_PER_SECOND;
const state = (): BlastState => ({ gather: 0, out: 0, radius: 0, strength: 0 });

/** The fight to Boromir's Horn of Gondor, its cast and the events up to its sounding. */
function horn(): { p: Playback; fx: Effects; cast: CastEvent; events: CombatEvent[] } {
  const p = new Playback(createCombat({ seed: 1, stage: 2, teams: fightBoards('tanks', 'mixed', 1) }));
  p.playing = false;
  const fx = new Effects(p);
  let cast: CastEvent | undefined;
  const events: CombatEvent[] = [];
  while (cast === undefined || p.combat.tick <= cast.releaseTick) {
    const step = p.step();
    fx.update();
    cast ??= step.find((e): e is CastEvent => e.type === 'cast' && e.ability === 'Horn of Gondor');
    if (cast !== undefined) events.push(...step);
  }
  return { p, fx, cast, events };
}

describe("a horn's blast", () => {
  it('reaches a place later the further it is, from its first ring to its reach over HORN_LOOKS.blast.seconds', () => {
    const { seconds, from } = HORN_LOOKS.blast;
    expect(passesAfter(4, from)).toBe(0);
    expect(passesAfter(4, 0)).toBe(0);
    expect(passesAfter(4, 4)).toBeCloseTo(seconds * T);
    expect(passesAfter(4, 9)).toBeCloseTo(seconds * T);
    // It eases out, so it is past half its reach in under half its time.
    expect(passesAfter(4, from + (4 - from) / 2)).toBeLessThan((seconds * T) / 2);
    let last = -1;
    for (let d = 0.5; d < 4; d += 0.5) {
      expect(passesAfter(4, d)).toBeGreaterThan(last);
      last = passesAfter(4, d);
    }
  });

  it('gathers through the wind-up, bursts out to its reach as it sounds, and drops away with an interrupt', () => {
    const horns = new Horns(null as never);
    const blast: HornBlast = { start: 100, end: 112 + HORN_LOOKS.blast.poolSeconds * T, unit: 0, release: 112, x: 0, z: 0, reach: 4, dropped: null };
    const at = (b: HornBlast, time: number) => ({ ...horns.blastInto(state(), b, time) });
    expect(at(blast, 100).gather).toBe(0);
    expect(at(blast, 106).gather).toBeGreaterThan(0);
    expect(at(blast, 111).gather).toBeGreaterThan(at(blast, 106).gather);
    expect(at(blast, 111).out).toBeLessThan(0);
    expect(at(blast, 112)).toMatchObject({ gather: 0, out: 0, radius: HORN_LOOKS.blast.from, strength: 1 });
    const sounded = at(blast, 112 + HORN_LOOKS.blast.seconds * T);
    expect(sounded.out).toBeCloseTo(1);
    expect(sounded.radius).toBeCloseTo(4);
    // Interrupted on 106, ending 3 ticks later: half by 107.5, nothing by 109.
    const dropped = { ...blast, dropped: 106, end: 109 };
    expect(at(dropped, 107.5).strength).toBeCloseTo(0.5);
    expect(at(dropped, 109).strength).toBe(0);
  });
});

describe('Horn of Gondor', () => {
  it('bursts from Boromir out over the hexes it reaches as it sounds, owned by the cast', () => {
    const { fx, cast } = horn();
    expect(cast).toMatchObject({ tick: 202, releaseTick: 214, unit: 4 });
    const centre = hexToWorld(cast.aims[1]!.centre!);
    expect(fx.horns.blasts).toEqual([
      { start: 202, end: 214 + HORN_LOOKS.blast.poolSeconds * T, unit: 4, release: 214, x: centre.x, z: centre.z, reach: expect.closeTo(2 * HEX_SPACING + HEX_REACH), dropped: null },
    ]);
  });

  it('calls each ally its rally reaches once, with a column, and chains each enemy it taunts, each as the blast gets there', () => {
    const { p, fx, cast, events } = horn();
    const statuses = events.filter((e) => e.type === 'status' && e.source === 4 && e.tick === 214);
    const taunted = new Set(statuses.flatMap((e) => (e.type === 'status' && e.status === 'taunt' ? [e.target] : [])));
    const buffed = new Set(statuses.flatMap((e) => (e.type === 'status' && e.status === 'buff' ? [e.target] : [])));
    expect(taunted).toEqual(new Set([0, 1, 2]));
    expect(buffed).toEqual(new Set([3, 4]));
    const calls = fx.horns.calls;
    expect(calls.length).toBe(5);
    expect(new Set(calls.filter((c) => !c.ally).map((c) => c.unit))).toEqual(taunted);
    expect(new Set(calls.filter((c) => c.ally).map((c) => c.unit))).toEqual(buffed);
    const blast = fx.horns.blasts[0]!;
    const far = (unit: number) => {
      const at = p.positionInto({ x: 0, z: 0 }, unit, 214);
      return Math.hypot(at.x - blast.x, at.z - blast.z);
    };
    for (const c of calls) {
      expect(c).toMatchObject({ source: 4, land: 214 });
      expect(c.start).toBeCloseTo(214 + passesAfter(blast.reach, far(c.unit)));
      expect(c.end - c.start).toBeCloseTo((c.ally ? HORN_LOOKS.ally.seconds : HORN_LOOKS.chain.seconds) * T);
    }
    // Boromir, at its heart, is reached as it sounds; Éomer, further off, after.
    expect(calls.find((c) => c.unit === 4)!.start).toBe(214);
    expect(calls.find((c) => c.unit === 3)!.start).toBeGreaterThan(214);
    expect(fx.horns.rallied(3, 214)).toBe(true);
    expect(fx.horns.rallied(0, 214)).toBe(false);
    expect(cast.aims.length).toBe(2);
  });

  it('takes the place of the wave, the shockwave and the glows Effects draws for another cast, and keeps its telegraph', () => {
    const { fx } = horn();
    const colour = ABILITY_LOOKS.boromir!.colour;
    expect(fx.rings.filter((r) => r.colour === colour)).toEqual([]);
    expect(fx.glows.filter((g) => g.colour === colour && g.start === 214 && (g.unit === 3 || g.unit === 4))).toEqual([]);
    expect(fx.bursts.filter((b) => b.colour === colour && b.unit === null && b.start === 214)).toEqual([]);
    expect(fx.marks.filter((m) => m.start === 202 && m.colour === colour).length).toBe(19);
  });
});
