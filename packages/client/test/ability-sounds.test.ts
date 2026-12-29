import { TICKS_PER_SECOND, UNITS, type CastEvent, type CombatEvent } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { stage, timing } from '../art/sound-study/staging.js';
import { STUDY } from '../art/sound-study/takes.js';
import { ABILITY_LEVELS } from '../src/ability-levels.js';
import { ABILITY_SOUNDS } from '../src/ability-sounds.js';
import { ABILITY_VOICES, AbilityWatch, type AbilityPart, type Watched } from '../src/ability-watch.js';
import { Playback } from '../src/playback.js';
import type { Tone } from '../src/sound.js';

const valid = (tones: readonly Tone[]) => {
  for (const t of tones) {
    expect(t.hz).toBeGreaterThan(0);
    if (t.to !== undefined) expect(t.to).toBeGreaterThan(0);
    expect(t.at ?? 0).toBeGreaterThanOrEqual(0);
    expect(t.attack).toBeGreaterThan(0);
    expect(t.decay).toBeGreaterThan(0);
    expect(t.gain).toBeGreaterThan(0);
    expect(t.gain).toBeLessThanOrEqual(60);
  }
};

describe('ability sounds', () => {
  it('give every unit of the roster a sound, made of tones that start, rise and die away', () => {
    expect(Object.keys(ABILITY_SOUNDS).sort()).toEqual(Object.keys(UNITS).sort());
    for (const sound of Object.values(ABILITY_SOUNDS)) {
      valid(sound.cast);
      for (let k = 0; k < 5; k++) {
        valid(sound.impact(k));
        for (const travel of [0, 0.3, 1.5]) valid(sound.release?.(k, travel) ?? []);
      }
    }
  });

  it('each have a level, which lifts the quiet takes and lowers the loud ones', () => {
    expect(Object.keys(ABILITY_LEVELS).sort()).toEqual(Object.keys(UNITS).sort());
    const levels = Object.values(ABILITY_LEVELS);
    expect(Math.min(...levels)).toBeGreaterThan(25);
    expect(Math.max(...levels)).toBeLessThan(400);
    expect(ABILITY_LEVELS.gollum).toBeGreaterThan(100);
    expect(ABILITY_LEVELS.gandalf).toBeLessThan(100);
  });

  it('are the takes chosen in the ability-sound study, or for a unit with none chosen yet, its first', () => {
    for (const u of STUDY) {
      const take = u.takes[u.chosen ?? 0]!;
      const sound = ABILITY_SOUNDS[u.id];
      expect(sound.cast, u.id).toEqual(take.cast);
      expect(sound.release === undefined, u.id).toBe(take.release === undefined);
      for (let k = 0; k < 5; k++) {
        expect(sound.impact(k), u.id).toEqual(take.impact(k));
        for (const travel of [0, 0.3, 1.5]) expect(sound.release?.(k, travel), u.id).toEqual(take.release?.(k, travel));
      }
    }
  });
});

function listen(playback: Playback, seconds: number, speed = 1): { time: number; part: AbilityPart }[] {
  playback.speed = speed;
  const watch = new AbilityWatch();
  const heard: { time: number; part: AbilityPart }[] = [];
  for (let frame = 0; frame < seconds * 60; frame++) {
    const events = playback.advance(1 / 60);
    for (const part of watch.hear(playback, events).play) heard.push({ time: playback.time, part });
  }
  return heard;
}

describe('the ability watch', () => {
  it("plays each part of a cast as the fight reaches it: the cast, each release and each landing, as the study's staged fights time them", () => {
    for (const u of STUDY) {
      const t = timing(u);
      const sound = ABILITY_SOUNDS[u.id];
      const expected = [t.cast, ...(sound.release ? t.releases : []), ...t.impacts].map((s) => s * TICKS_PER_SECOND).sort((a, b) => a - b);
      const heard = listen(new Playback(stage(u).combat), t.impacts.at(-1)! + 0.5).filter((h) => h.part.cast === `${stage(u).caster}@${Math.round(t.cast * TICKS_PER_SECOND)}`);
      expect(heard.map((h) => h.time).length, u.id).toBe(expected.length);
      heard.forEach((h, i) => {
        expect(h.time, `${u.id} part ${i}`).toBeGreaterThanOrEqual(expected[i]! - 1e-9);
        expect(h.time, `${u.id} part ${i}`).toBeLessThan(expected[i]! + 0.5 + 1e-9);
      });
      expect(heard[0]!.part.tones).toEqual(sound.cast);
      expect(heard.at(-1)!.part.tones, u.id).toEqual(sound.impact(t.impacts.length - 1));
      expect(heard[0]!.part.gain).toBe(ABILITY_LEVELS[u.id]);
    }
  });

  it('keeps the parts with what is seen at 4×, and times a release that lasts to its landing at that speed', () => {
    const saruman = STUDY.find((u) => u.id === 'saruman')!;
    const t = timing(saruman);
    const heard = listen(new Playback(stage(saruman).combat), (t.impacts[0]! + 0.5) / 4, 4);
    const lob = heard.find((h) => h.time >= t.releases[0]! * TICKS_PER_SECOND && h.time < t.impacts[0]! * TICKS_PER_SECOND)!;
    expect(lob.part.tones).toEqual(ABILITY_SOUNDS.saruman.release!(0, (t.impacts[0]! - t.releases[0]!) / 4));
    expect(heard.at(-1)!.time).toBeGreaterThanOrEqual(t.impacts[0]! * TICKS_PER_SECOND);
  });

  const units = [{ unitId: 'gandalf' }, { unitId: 'legolas' }, { unitId: 'goblin' }, ...Array.from({ length: 8 }, () => ({ unitId: 'sam' })), { unitId: 'frodo' }];
  const fight = (time: number): Watched & { time: number } => ({ combat: { state: { units } }, time, speed: 1 });
  const cast = (unit: number, tick: number, releaseTick = tick + 12): CastEvent => ({ type: 'cast', tick, unit, ability: '', releaseTick, readyTick: releaseTick + 6, aims: [] });

  const impactAt = (tick: number): CastEvent => ({
    ...cast(0, 1),
    aims: [{ side: 'enemy', delivery: 'strike', units: [{ unit: 2, landTick: tick }], hexes: [], hits: 1, hitGap: 0 }] as unknown as CastEvent['aims'],
  });

  it('cuts off an interrupted cast and drops the rest of it', () => {
    const watch = new AbilityWatch();
    const f = fight(1);
    expect(watch.hear(f, [impactAt(13)]).play).toHaveLength(1);
    f.time = 5;
    const cut = watch.hear(f, [{ type: 'interrupt', tick: 5, unit: 0, source: 2, castTick: 1 }]);
    expect(cut.stop).toEqual(['0@1']);
    f.time = 40;
    expect(watch.hear(f, []).play).toHaveLength(0);
    expect(watch.sounding).toBe(0);
  });

  it('plays nothing of a cast cut off in the frame it started in', () => {
    const watch = new AbilityWatch();
    const f = fight(2);
    const heard = watch.hear(f, [cast(0, 1), { type: 'interrupt', tick: 2, unit: 0, source: 2, castTick: 1 }, cast(1, 1)]);
    expect(heard.play.map((p) => p.cast)).toEqual(['1@1']);
    expect(heard.stop).toEqual(['0@1']);
    const dies = new AbilityWatch();
    expect(dies.hear(fight(2), [cast(0, 1), { type: 'death', tick: 2, unit: 0 } as CombatEvent]).play).toHaveLength(0);
  });

  it('cuts off a cast whose caster dies in its wind-up, but not one already released', () => {
    const watch = new AbilityWatch();
    const f = fight(1);
    watch.hear(f, [impactAt(13)]);
    f.time = 5;
    expect(watch.hear(f, [{ type: 'death', tick: 5, unit: 0 } as CombatEvent]).stop).toEqual(['0@1']);
    f.time = 20;
    expect(watch.hear(f, []).play).toHaveLength(0);
    const later = new AbilityWatch();
    const g = fight(1);
    later.hear(g, [impactAt(13)]);
    g.time = 13;
    expect(later.hear(g, []).play).toHaveLength(1);
    g.time = 14;
    expect(later.hear(g, [{ type: 'death', tick: 14, unit: 0 } as CombatEvent]).stop).toEqual([]);
  });

  const aimed = (unit: number, delivery: 'strike' | 'projectile', hits: number, gap: number, land: number): CastEvent => ({
    ...cast(unit, 1),
    aims: [{ side: 'enemy', delivery, units: [{ unit: 2, landTick: land }], hexes: [], hits, hitGap: gap }] as unknown as CastEvent['aims'],
  });
  const played = (event: CastEvent, dies?: number): number[] => {
    const watch = new AbilityWatch();
    const f = fight(1);
    const ticks = watch.hear(f, [event]).play.map(() => 1);
    for (let t = 2; t <= 120; t++) {
      f.time = t;
      const death = t === dies ? [{ type: 'death', tick: t, unit: event.unit } as CombatEvent] : [];
      ticks.push(...watch.hear(f, death).play.map(() => t));
    }
    return ticks;
  };

  it("drops the shots a caster that dies after its release never looses, but not those it loosed", () => {
    expect(ABILITY_SOUNDS.legolas.release).toBeDefined();
    const volley = aimed(1, 'projectile', 3, 3, 20);
    expect(played(volley)).toEqual([1, 13, 16, 19, 20, 23, 26]);
    expect(played(volley, 17)).toEqual([1, 13, 16, 20, 23]);
  });

  it("times each arrow of a slide to its own landing, whichever lands first, and looses none with nobody near (viewer-spec section 5)", () => {
    const slide = (lands: readonly number[]): CastEvent => ({
      ...cast(0, 1),
      aims: [{ side: 'enemy', select: 'nearSlide', delivery: 'slide', units: lands.map((landTick, k) => ({ unit: 2 + (k % 2), landTick })), hexes: [], hits: 1, hitGap: 3 }] as unknown as CastEvent['aims'],
    });
    const releases = (lands: readonly number[]) => {
      const watch = new AbilityWatch();
      const f = { combat: { state: { units: [{ unitId: 'saruman' }] } }, time: 1, speed: 1 };
      const parts = watch.hear(f, [slide(lands)]).play.slice(1);
      for (f.time = 2; f.time <= 13 + 3 * 3; f.time++) if ((f.time - 13) % 3 === 0) parts.push(...watch.hear(f, []).play.slice(0, 1));
      return parts.map((p) => p.tones);
    };
    const lands = [13 + 11, 13 + 3 + 8, 13 + 2 * 3 + 10, 13 + 3 * 3 + 7];
    expect(releases(lands)).toEqual([11, 8, 10, 7].map((ticks) => ABILITY_SOUNDS.saruman.release!(0, ticks / TICKS_PER_SECOND)));
    expect(releases([])).toEqual([]);
  });

  it('drops the strike hits and delayed steps that land after their caster has died', () => {
    expect(played(aimed(0, 'strike', 3, 5, 13))).toEqual([1, 13, 18, 23]);
    expect(played(aimed(0, 'strike', 3, 5, 13), 15)).toEqual([1, 13]);
    const slip = cast(11, 1);
    expect(played(slip)).toEqual([1, 13, 13 + 2 * TICKS_PER_SECOND]);
    expect(played(slip, 20)).toEqual([1, 13]);
  });

  it('lets go of a cast once it has played and died away, so later casts sound', () => {
    const watch = new AbilityWatch();
    const f = fight(1);
    watch.hear(f, [3, 4, 5, 6, 7, 8].map((unit) => cast(unit, 1)));
    expect(watch.sounding).toBe(ABILITY_VOICES);
    f.time = 200;
    watch.hear(f, []);
    expect(watch.sounding).toBe(0);
    expect(watch.hear(f, [cast(9, 200)]).play).toHaveLength(1);
  });

  it('is silent for monsters', () => {
    expect(new AbilityWatch().hear(fight(1), [cast(2, 1)]).play).toHaveLength(0);
  });

  it(`sounds at most ${ABILITY_VOICES} casts at once`, () => {
    const watch = new AbilityWatch();
    const heard = watch.hear(fight(1), units.map((_, i) => cast(i, 1)).filter((c) => c.unit !== 2));
    expect(heard.play).toHaveLength(ABILITY_VOICES);
    expect(watch.sounding).toBe(ABILITY_VOICES);
  });

  it('stops everything when the fight on screen changes or goes', () => {
    const watch = new AbilityWatch();
    const f = fight(1);
    watch.hear(f, [cast(0, 1), cast(1, 1)]);
    expect(watch.hear(null, []).stop).toEqual(['0@1', '1@1']);
    watch.hear(f, [cast(0, 1)]);
    expect(watch.hear(fight(1), []).stop).toEqual(['0@1']);
  });
});
