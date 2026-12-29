import {
  TICKS_PER_SECOND,
  createCombat,
  type CastEvent,
  type Combat,
  type CombatEvent,
  type Hex,
  type ItemId,
  type PlacedUnit,
  type Star,
} from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { CLIPS, FADE_TICKS, MOMENT_FADE, VICTORY_GAP_TICKS, VICTORY_HOLD_TICKS, VICTORY_STAGGER_TICKS, clipsNeeded, fightFacing, fightPose, fightPoseInto, labelLift, newPose, planningPose, planningPoseInto, sinkDelay, victoryGap, type ClipLengths, type ClipName, type Pose } from '../src/animation.js';
import { Effects } from '../src/effects.js';
import { EFFECTS } from '../src/look.js';
import { PRESETS } from '../src/boards.js';
import { Playback, facing } from '../src/playback.js';

const RISES = { victory: 0.6, moment: 0.9 };
const LENGTHS: ClipLengths = { idle: 2.4, move: 0.6, attack: 0.9, cast: 0.7, stun: 0.8, death: 0.4, victory: 0.5 };

function placed(unitId: PlacedUnit['unitId'], col: number, row: number, star: Star = 1, items: readonly ItemId[] = []): PlacedUnit {
  return { unitId, star, col, row, items };
}

function combat(A: readonly PlacedUnit[], B: readonly PlacedUnit[], seed = 1): Combat {
  return createCombat({ seed, stage: 2, teams: { A, B } });
}

function finished(fight: Combat): Playback {
  const p = new Playback(fight);
  while (!p.combat.isOver()) p.advance(1);
  p.advance(10);
  return p;
}

function pose(p: Playback, unit: number, time: number, still = false): Pose {
  return fightPose(p, unit, LENGTHS, { time, still });
}

function expectPlaying(actual: Pose, clip: ClipName, time: number): void {
  expect({ clip: actual.clip, from: actual.from, weight: actual.weight }).toEqual({ clip, from: null, weight: 1 });
  expect(actual.time).toBeCloseTo(time, 9);
}

function expectFading(actual: Pose, clip: ClipName, time: number, from: ClipName, fromTime: number, weight: number): void {
  expect(actual.clip).toBe(clip);
  expect(actual.time).toBeCloseTo(time, 9);
  expect(actual.from?.clip).toBe(from);
  expect(actual.from?.time).toBeCloseTo(fromTime, 9);
  expect(actual.weight).toBeCloseTo(weight, 9);
}

function stunEvent(target: number, tick: number, expiresTick: number, source: number): CombatEvent {
  return { type: 'status', tick, source, target, status: 'stun', stat: null, value: null, expiresTick, trait: null };
}

function dashesOf(p: Playback, unit: number): { tick: number; departTick: number; arriveTick: number }[] {
  return p.combat.events.flatMap((e) => (e.type === 'dash' && e.unit === unit ? [{ tick: e.tick, departTick: e.departTick, arriveTick: e.arriveTick }] : []));
}

function ticksOf(p: Playback, type: 'move' | 'dash' | 'attack' | 'cast' | 'death', unit: number): number[] {
  return p.combat.events.filter((e) => e.type === type && 'unit' in e && e.unit === unit).map((e) => e.tick);
}

function within(ticks: readonly number[], first: number, last: number): number[] {
  return ticks.filter((t) => t >= first && t <= last);
}

function stepsOf(p: Playback, unit: number): [number, number][] {
  return p.combat.events.flatMap((e): [number, number][] => (e.type === 'move' && e.unit === unit ? [[e.tick, e.arriveTick]] : []));
}

function stunsOf(p: Playback, unit: number): [number, number | null][] {
  return p.combat.events.flatMap((e): [number, number | null][] =>
    e.type === 'status' && e.status === 'stun' && e.target === unit ? [[e.tick, e.expiresTick]] : [],
  );
}

function startingWithin<T extends readonly [number, ...unknown[]]>(spans: readonly T[], first: number, last: number): T[] {
  return spans.filter(([t]) => t >= first && t <= last);
}

function endOf(p: Playback): { tick: number; outcome: string } {
  const end = p.combat.events.find((e) => e.type === 'end');
  if (end?.type !== 'end') throw new Error('The fight should be over.');
  return { tick: end.tick, outcome: end.outcome };
}

function unitsOf(p: Playback): string[] {
  return p.combat.state.units.map((u) => u.unitId);
}

function walkingDuel(): Playback {
  const p = finished(combat([placed('sam', 3, 0)], [placed('dain', 3, 0)]));
  expect(unitsOf(p)).toEqual(['sam', 'dain']);
  return p;
}

function stunningDuel(): Playback {
  const p = finished(combat([placed('beregond', 3, 3)], [placed('dain', 3, 3)]));
  expect(unitsOf(p)).toEqual(['beregond', 'dain']);
  return p;
}

function doubleStun(): Playback {
  const p = finished(combat([placed('beregond', 2, 3), placed('beregond', 4, 3)], [placed('dain', 3, 3)]));
  expect(unitsOf(p)).toEqual(['beregond', 'beregond', 'dain']);
  return p;
}

function gandalfStunsFight(): Combat {
  return combat([placed('ringwraith', 2, 3), placed('gandalf', 4, 3)], [placed('aragorn', 3, 3)]);
}

function gandalfStuns(): Playback {
  const p = finished(gandalfStunsFight());
  expect(unitsOf(p)).toEqual(['ringwraith', 'gandalf', 'aragorn']);
  return p;
}

function fastBilbo(): Playback {
  const p = finished(combat([placed('bilbo', 3, 3, 1, ['bow', 'bow', 'bow'])], [placed('gimli', 3, 3, 2)]));
  expect(unitsOf(p)).toEqual(['bilbo', 'gimli']);
  return p;
}

function khamulRidesFight(): Combat {
  return combat([placed('khamul', 3, 3)], [placed('dain', 3, 3), placed('dain', 4, 3)]);
}

function khamulRides(): Playback {
  const p = finished(khamulRidesFight());
  expect(unitsOf(p)).toEqual(['khamul', 'dain', 'dain']);
  return p;
}

function sauronSweeps(): Playback {
  const p = finished(combat([placed('sauron', 3, 3)], [placed('gimli', 3, 3), placed('gimli', 4, 3)], 2));
  expect(unitsOf(p)).toEqual(['sauron', 'gimli', 'gimli']);
  return p;
}

function stunnedAfterAttack(): Playback {
  return finished(withEvents(combat(PRESETS.items, PRESETS.items), [stunEvent(1, 399, 429, 11)]));
}

function expectStunnedAfterAttack(p: Playback): void {
  expect(p.combat.state.units[1]).toMatchObject({ unitId: 'dain', team: 'A' });
  expect(p.combat.state.units[11]).toMatchObject({ unitId: 'beregond', team: 'B' });
  expect(within(ticksOf(p, 'attack', 1), 380, 470)).toEqual([393, 463]);
  expect(within(ticksOf(p, 'cast', 1), 380, 470)).toEqual([]);
  expect(startingWithin(stepsOf(p, 1), 380, 470)).toEqual([]);
  expect(startingWithin(stunsOf(p, 1), 380, 470)).toEqual([[399, 429]]);
}

function presets(a: keyof typeof PRESETS, b: keyof typeof PRESETS, seed = 1): Playback {
  return finished(combat(PRESETS[a], PRESETS[b], seed));
}

describe('the clips', () => {
  it('are the seven a rigged model has and the moment of a book model, and fade over 3 ticks', () => {
    expect(CLIPS).toEqual(['idle', 'move', 'attack', 'cast', 'stun', 'death', 'victory', 'moment']);
    expect(FADE_TICKS).toBe(3);
  });

  it('are all seven for a fighter that casts, and the six without cast for one with no ability', () => {
    expect(clipsNeeded(true)).toEqual(['idle', 'move', 'attack', 'cast', 'stun', 'death', 'victory']);
    expect(clipsNeeded(false)).toEqual(['idle', 'move', 'attack', 'stun', 'death', 'victory']);
  });
});

describe('a model without cast', () => {
  const SIX: ClipLengths = { idle: 2.4, move: 0.6, attack: 0.9, stun: 0.8, death: 0.4, victory: 0.5 };

  function poses(p: Playback, unit: number, lengths: ClipLengths): Pose[] {
    const all: Pose[] = [];
    for (let t = 0; t <= p.time; t += 1 / 3) all.push(fightPose(p, unit, lengths, { time: t }));
    return all;
  }

  it('plays a goblin through a whole fight, which it never casts in, without asking for cast', () => {
    const p = finished(combat([placed('gimli', 3, 3)], [placed('goblin', 3, 3), placed('goblin', 4, 3)]));
    expect(unitsOf(p)).toEqual(['gimli', 'goblin', 'goblin']);
    for (const goblin of [1, 2]) {
      expect(ticksOf(p, 'cast', goblin)).toEqual([]);
      expect(ticksOf(p, 'attack', goblin).length).toBeGreaterThan(0);
      const all = poses(p, goblin, SIX);
      expect(all.some((pose) => pose.clip === 'attack'), 'it attacks').toBe(true);
      for (const pose of all) {
        expect(pose.clip).not.toBe('cast');
        expect(pose.from?.clip).not.toBe('cast');
        expect(Number.isFinite(pose.time) && pose.time >= 0 && pose.time <= SIX[pose.clip as Exclude<ClipName, 'cast'>]!).toBe(true);
      }
    }
  });

  it('never plays cast, even for a cast it should never have', () => {
    const p = walkingDuel();
    expect(within(ticksOf(p, 'cast', 0), 240, 300)).toEqual([253]);
    expectPlaying(pose(p, 0, 253), 'cast', 0);
    for (const each of poses(p, 0, SIX)) {
      expect(each.clip).not.toBe('cast');
      expect(each.from?.clip).not.toBe('cast');
      expect(Number.isFinite(each.time)).toBe(true);
    }
  });
});

describe('idle', () => {
  it('plays when nothing else applies, 0.37 s further on for each id', () => {
    const p = walkingDuel();
    expect(stepsOf(p, 0)[0]).toEqual([1, 16]);
    expect(stepsOf(p, 1)[0]).toEqual([1, 16]);
    expectPlaying(pose(p, 0, 0.5), 'idle', 0.5 / 30);
    expectPlaying(pose(p, 1, 0.5), 'idle', 0.5 / 30 + 0.37);
  });

  it('plays on through a lead-in before tick 0, wrapped into the clip rather than below its start', () => {
    const p = walkingDuel();
    expectPlaying(pose(p, 0, -30), 'idle', 2.4 - 1);
    expectPlaying(pose(p, 1, -30), 'idle', 2.4 - 1 + 0.37);
  });

  it('picks up where it would have been when a unit goes back to it, wrapped at the clip’s length', () => {
    const p = walkingDuel();
    expect(ticksOf(p, 'attack', 0).slice(0, 2)).toEqual([46, 96]);
    expect(ticksOf(p, 'attack', 1).slice(0, 2)).toEqual([46, 96]);
    expectPlaying(pose(p, 0, 80), 'idle', 80 / 30 - 2.4);
    expectPlaying(pose(p, 1, 80), 'idle', 80 / 30 + 0.37 - 2.4);
  });
});

describe('a step', () => {
  it('plays one move cycle per step, and runs on from one step into the next without a seam', () => {
    const p = walkingDuel();
    expect(stepsOf(p, 0)).toEqual([
      [1, 16],
      [16, 31],
      [31, 46],
    ]);
    expectPlaying(pose(p, 0, 6), 'move', 0.2);
    expectPlaying(pose(p, 0, 15.5), 'move', 0.58);
    expectPlaying(pose(p, 0, 16.5), 'move', 0.02);
    expectPlaying(pose(p, 0, 23.5), 'move', 0.3);
    expectPlaying(pose(p, 0, 31.5), 'move', 0.02);
  });

  it('fades in over idle when a unit starts to walk, every unit idling before the fight starts', () => {
    const p = walkingDuel();
    expect(stepsOf(p, 0)[0]).toEqual([1, 16]);
    expectFading(pose(p, 0, 1), 'move', 0, 'idle', 1 / 30, 0);
    expectFading(pose(p, 0, 2), 'move', 0.04, 'idle', 2 / 30, 1 / 3);
    expectFading(pose(p, 1, 2), 'move', 0.04, 'idle', 2 / 30 + 0.37, 1 / 3);
    expectPlaying(pose(p, 0, 4), 'move', 0.12);
  });

  it('plays when it starts after an action whose clip is still playing', () => {
    const p = khamulRides();
    expect(within(ticksOf(p, 'attack', 2), 150, 200)).toEqual([166]);
    expect(within(ticksOf(p, 'cast', 2), 150, 200)).toEqual([]);
    expect(startingWithin(stepsOf(p, 2), 150, 200)).toEqual([
      [185, 200],
      [200, 215],
    ]);
    expectFading(pose(p, 2, 186), 'move', 0.04, 'attack', 20 / 30, 1 / 3);
    expectPlaying(pose(p, 2, 190), 'move', 0.2);
  });
});

describe('a dash', () => {
  it('plays move at twice its speed from when it sets off until it arrives, cutting in at full weight', () => {
    const p = finished(combat([placed('merry', 2, 0), placed('bilbo', 4, 0)], [placed('gimli', 3, 0)]));
    expect(unitsOf(p)).toEqual(['merry', 'bilbo', 'gimli']);
    expect(dashesOf(p, 0)).toEqual([{ tick: 0, departTick: 0, arriveTick: 30 }]);
    expect(dashesOf(p, 1)).toEqual([{ tick: 0, departTick: 0, arriveTick: 30 }]);
    expect(ticksOf(p, 'attack', 0)[0]).toBe(33);
    expect(ticksOf(p, 'attack', 1)[0]).toBe(33);
    for (const unit of [0, 1]) {
      expectPlaying(pose(p, unit, 0), 'move', 0);
      expectPlaying(pose(p, unit, 0.5), 'move', 1 / 30);
      expectPlaying(pose(p, unit, 4.5), 'move', 0.3);
      expectPlaying(pose(p, unit, 20), 'move', 40 / 30 - 2 * 0.6);
      expectPlaying(pose(p, unit, 29.5), 'move', 59 / 30 - 3 * 0.6);
    }
    expectFading(pose(p, 0, 30), 'idle', 1, 'move', 60 / 30 - 3 * 0.6, 0);
    expectFading(pose(p, 0, 31), 'idle', 31 / 30, 'move', 62 / 30 - 3 * 0.6, 1 / 3);
    expectFading(pose(p, 1, 32), 'idle', 32 / 30 + 0.37, 'move', 64 / 30 - 3 * 0.6, 2 / 3);
    expectPlaying(pose(p, 0, 33), 'attack', 0);
  });

  it('plays the cast through the wind-up, then cuts to move from when it sets off, and idles after it arrives', () => {
    const p = finished(combat([placed('grishnakh', 3, 3)], [placed('dain', 3, 3), placed('legolas', 5, 0)]));
    expect(unitsOf(p)).toEqual(['grishnakh', 'dain', 'legolas']);
    expect(within(ticksOf(p, 'attack', 0), 70, 140)).toEqual([77, 137]);
    expect(p.combat.events.find((e) => e.type === 'cast' && e.unit === 0)).toMatchObject({ tick: 108, releaseTick: 119, readyTick: 137 });
    expect(dashesOf(p, 0)).toEqual([{ tick: 108, departTick: 119, arriveTick: 134 }]);
    expect(stepsOf(p, 0)).toEqual([]);
    expectPlaying(pose(p, 0, 108), 'cast', 0);
    expectPlaying(pose(p, 0, 112), 'cast', 4 / 30);
    expectPlaying(pose(p, 0, 118.5), 'cast', 10.5 / 30);
    expectPlaying(pose(p, 0, 119), 'move', 0);
    expectPlaying(pose(p, 0, 120), 'move', 2 / 30);
    expectPlaying(pose(p, 0, 126.5), 'move', 0.5);
    expectPlaying(pose(p, 0, 133.5), 'move', 29 / 30 - 0.6);
    expectFading(pose(p, 0, 135), 'idle', 135 / 30 - 2.4, 'move', 32 / 30 - 0.6, 1 / 3);
    expectPlaying(pose(p, 0, 137), 'attack', 0);
    const lengths: ClipLengths = { ...LENGTHS, cast: 1 };
    expectPlaying(fightPose(p, 0, lengths, { time: 118.5 }), 'cast', 10.5 / 30);
    expectPlaying(fightPose(p, 0, lengths, { time: 119 }), 'move', 0);
    expectFading(fightPose(p, 0, lengths, { time: 135 }), 'cast', 27 / 30, 'move', 32 / 30 - 0.6, 1 / 3);
  });
});

describe('an action', () => {
  it('plays an attack from its event until the clip ends, then fades back to idle over it, held on its last frame', () => {
    const p = walkingDuel();
    expect(ticksOf(p, 'attack', 0).slice(0, 2)).toEqual([46, 96]);
    expectPlaying(pose(p, 0, 50), 'attack', 4 / 30);
    expectPlaying(pose(p, 0, 72.5), 'attack', 26.5 / 30);
    expectFading(pose(p, 0, 74), 'idle', 74 / 30 - 2.4, 'attack', 0.9, 1 / 3);
    expectPlaying(pose(p, 0, 77), 'idle', 77 / 30 - 2.4);
  });

  it('cuts in at full weight from idle on its tick, so its first frame, the wind-up, shows', () => {
    const p = walkingDuel();
    expect(ticksOf(p, 'attack', 0).slice(0, 2)).toEqual([46, 96]);
    expectPlaying(pose(p, 0, 95.5), 'idle', 95.5 / 30 - 2.4);
    expectPlaying(pose(p, 0, 96), 'attack', 0);
    expectPlaying(pose(p, 0, 96.5), 'attack', 0.5 / 30);
    expectPlaying(pose(p, 0, 98), 'attack', 2 / 30);
    expectPlaying(pose(p, 1, 96), 'attack', 0);
  });

  it('blends from the last stride for two ticks as a step arrives', () => {
    const p = walkingDuel();
    expect(stepsOf(p, 0)[2]).toEqual([31, 46]);
    expect(ticksOf(p, 'attack', 0)[0]).toBe(46);
    expectFading(pose(p, 0, 46), 'attack', 0, 'move', 0, 0);
    expectFading(pose(p, 0, 47.5), 'attack', 0.05, 'move', 0, 0.75);
    expectPlaying(pose(p, 0, 48), 'attack', 2 / 30);
  });

  it('finishes the blend before a ranged unit releases its shot', () => {
    const p = finished(combat([placed('faramir', 0, 0)], [placed('dain', 6, 0)]));
    const first = ticksOf(p, 'attack', 0)[0]!;
    expect(stepsOf(p, 0).some(([, end]) => end === first)).toBe(true);
    expectFading(pose(p, 0, first + 1), 'attack', 1 / 30, 'move', 0, 0.5);
    expectPlaying(pose(p, 0, first + 3), 'attack', 3 / 30);
  });

  it('blends the Orc grunt’s arriving stride into the chop without delaying the hit or later attacks', () => {
    const p = finished(combat([placed('gothmog', 3, 3)], [placed('dain', 3, 3)]));
    const grunt = unitsOf(p).indexOf('orc-grunt');
    expect(grunt).toBeGreaterThan(-1);
    const [first, next] = ticksOf(p, 'attack', grunt);
    expect(stepsOf(p, grunt)[0]?.[1]).toBe(first);
    expectFading(pose(p, grunt, first!), 'attack', 0, 'move', 0, 0);
    expectFading(pose(p, grunt, first! + 1), 'attack', 1 / 30, 'move', 0, 0.5);
    expectPlaying(pose(p, grunt, first! + 2), 'attack', 2 / 30);
    expectPlaying(pose(p, grunt, first! + 7), 'attack', 7 / 30);
    expectPlaying(pose(p, grunt, next!), 'attack', 0);
  });

  it('cuts into a cast at full weight over the attack before it, and plays it until the clip ends', () => {
    const p = walkingDuel();
    expect(ticksOf(p, 'attack', 0)).toEqual(expect.arrayContaining([246, 296]));
    expect(ticksOf(p, 'attack', 0).filter((t) => t > 246 && t < 296)).toEqual([]);
    expect(ticksOf(p, 'cast', 0)[0]).toBe(253);
    expectPlaying(pose(p, 0, 253), 'cast', 0);
    expectPlaying(pose(p, 0, 254), 'cast', 1 / 30);
    expectPlaying(pose(p, 0, 266), 'cast', 13 / 30);
    expectFading(pose(p, 0, 275), 'idle', 275 / 30 - 3 * 2.4, 'cast', 0.7, 1 / 3);
  });

  it('cuts back to the start without a fade when the next attack comes before the clip ends', () => {
    const p = fastBilbo();
    expect(ticksOf(p, 'attack', 0).slice(0, 4)).toEqual([1, 27, 53, 79]);
    expectPlaying(pose(p, 0, 1), 'attack', 0);
    expectPlaying(pose(p, 0, 26.5), 'attack', 25.5 / 30);
    expectPlaying(pose(p, 0, 27.5), 'attack', 0.5 / 30);
    expectPlaying(pose(p, 0, 29), 'attack', 2 / 30);
    expectPlaying(pose(p, 0, 53.5), 'attack', 0.5 / 30);
  });

  it('cuts from one action into another at full weight', () => {
    const lengths: ClipLengths = { ...LENGTHS, cast: 0.9 };
    const p = fastBilbo();
    const at = (time: number) => fightPose(p, 0, lengths, { time });
    expect(ticksOf(p, 'attack', 0).slice(3, 5)).toEqual([79, 105]);
    expect(ticksOf(p, 'cast', 0)[0]).toBe(80);
    expectPlaying(at(80), 'cast', 0);
    expectPlaying(at(81), 'cast', 1 / 30);
    expectPlaying(at(104.5), 'cast', 24.5 / 30);
    expectPlaying(at(105), 'attack', 0);
    expectPlaying(at(106), 'attack', 1 / 30);
  });

  it('plays one clip at full weight for more attacks on the same tick, such as the Bow of the Galadhrim’s', () => {
    const p = finished(combat([placed('legolas', 3, 0, 1, ['galadhrim-bow'])], [placed('gimli', 2, 3), placed('gimli', 4, 3)]));
    expect(unitsOf(p)).toEqual(['legolas', 'gimli', 'gimli']);
    expect(ticksOf(p, 'attack', 0).slice(0, 4)).toEqual([1, 1, 32, 32]);
    expectPlaying(pose(p, 0, 1), 'attack', 0);
    expectPlaying(pose(p, 0, 2), 'attack', 1 / 30);
    expectPlaying(pose(p, 0, 27.5), 'attack', 26.5 / 30);
    expectFading(pose(p, 0, 29), 'idle', 29 / 30, 'attack', 0.9, 1 / 3);
    expectPlaying(pose(p, 0, 32), 'attack', 0);
    expectPlaying(pose(p, 0, 33), 'attack', 1 / 30);
  });

  it('plays a cast that comes on the same tick as an attack', () => {
    const cast: CastEvent = { type: 'cast', tick: 46, unit: 0, ability: 'Loyal', releaseTick: 58, readyTick: 61, aims: [] };
    for (const before of [false, true]) {
      const p = finished(withEvents(combat([placed('sam', 3, 0)], [placed('gimli', 3, 0)]), [cast], before));
      expect(ticksOf(p, 'attack', 0)[0]).toBe(46);
      expect(ticksOf(p, 'cast', 0)[0]).toBe(46);
      expectPlaying(pose(p, 0, 46), 'cast', 0);
      expectPlaying(pose(p, 0, 50), 'cast', 4 / 30);
    }
  });

  it('fades back in when it comes back after a step hid it', () => {
    const p = presets('control', 'control', 5);
    expect(p.combat.state.units[9]).toMatchObject({ unitId: 'theoden', team: 'B' });
    expect(within(ticksOf(p, 'attack', 9), 204, 264)).toEqual([216, 259]);
    expect(within(ticksOf(p, 'cast', 9), 204, 264)).toEqual([]);
    expect(startingWithin(stepsOf(p, 9), 204, 264)).toEqual([[219, 234]]);
    expect(startingWithin(stunsOf(p, 9), 204, 264)).toEqual([]);
    expectPlaying(pose(p, 9, 217), 'attack', 1 / 30);
    expectFading(pose(p, 9, 220), 'move', 0.04, 'attack', 4 / 30, 1 / 3);
    expectPlaying(pose(p, 9, 224), 'move', 0.2);
    expectFading(pose(p, 9, 235), 'attack', 19 / 30, 'move', 0.04, 1 / 3);
    expectFading(pose(p, 9, 235.5), 'attack', 19.5 / 30, 'move', 0.06, 0.5);
    expectPlaying(pose(p, 9, 237), 'attack', 21 / 30);
    expectFading(pose(p, 9, 244), 'idle', 244 / 30 + 9 * 0.37 - 4 * 2.4, 'attack', 0.9, 1 / 3);
    expectPlaying(pose(p, 9, 259), 'attack', 0);
  });

  it('fades back in when it comes back after a stun hid it', () => {
    const lengths: ClipLengths = { ...LENGTHS, attack: 1.5 };
    const p = stunnedAfterAttack();
    const at = (time: number) => fightPose(p, 1, lengths, { time });
    expectStunnedAfterAttack(p);
    expectPlaying(at(393.5), 'attack', 0.5 / 30);
    expectFading(at(400), 'stun', 1 / 30, 'attack', 7 / 30, 1 / 3);
    expectPlaying(at(412), 'stun', 13 / 30);
    expectFading(at(429), 'attack', 36 / 30, 'stun', 30 / 30 - 0.8, 0);
    expectFading(at(430), 'attack', 37 / 30, 'stun', 31 / 30 - 0.8, 1 / 3);
    expectFading(at(430.5), 'attack', 37.5 / 30, 'stun', 31.5 / 30 - 0.8, 0.5);
    expectPlaying(at(432), 'attack', 39 / 30);
    expectFading(at(439), 'idle', 439 / 30 + 0.37 - 6 * 2.4, 'attack', 1.5, 1 / 3);
    expectPlaying(at(463), 'attack', 0);
  });
});

describe('a melee attack', () => {
  it('stays forward when the next blow starts before the first one recovers', () => {
    const fight = combat([placed('sam', 3, 0)], [placed('gimli', 3, 0)]);
    const p = finished(withEvents(fight, [{ type: 'attack', unit: 0, target: 1, tick: 52, hitTick: 59, ranged: false }]));
    expect(ticksOf(p, 'attack', 0).slice(0, 2)).toEqual([46, 52]);
    const impact = p.lungeOffset(0, 53);
    expect(Math.hypot(impact.x, impact.z)).toBeGreaterThan(0);
    for (let t = 53; t <= 65; t += 0.25) {
      expect(p.lungeOffset(0, t).x).toBeCloseTo(impact.x, 9);
      expect(p.lungeOffset(0, t).z).toBeCloseTo(impact.z, 9);
    }
    expect(p.lungeOffset(0, 72)).toEqual({ x: 0, z: 0 });
  });

  it('keeps the impact offset when a target moves away after contact', () => {
    const fight = combat([placed('sam', 3, 3)], [placed('gimli', 3, 3)]);
    const from = fight.state.units[1]!.hex;
    const to = { q: from.q + 1, r: from.r };
    const p = finished(withEvents(fight, [{ type: 'move', unit: 1, tick: 9, arriveTick: 24, from, to }]));
    expect(ticksOf(p, 'attack', 0)[0]).toBe(1);
    expect(p.position(1, 13)).not.toEqual(p.position(1, 8));
    const impact = p.lungeOffset(0, 8);
    expect(Math.hypot(impact.x, impact.z)).toBeGreaterThan(0);
    expect(p.lungeOffset(0, 13)).toEqual(impact);
    const halfway = p.lungeOffset(0, 14 + 7 / 2);
    expect(halfway.x).toBeCloseTo(impact.x / 2, 9);
    expect(halfway.z).toBeCloseTo(impact.z / 2, 9);
  });

  it.each(['move', 'dash', 'displace', 'death'] as const)('lets go of the lunge over three ticks on %s', (type) => {
    const fight = combat([placed('sam', 3, 3)], [placed('gimli', 3, 3)]);
    const from = fight.state.units[0]!.hex;
    const to = { q: from.q + 1, r: from.r };
    const move = { unit: 0, tick: 9, arriveTick: 24, from, to };
    const event: CombatEvent = type === 'move' ? { type, ...move }
      : type === 'dash' ? { type, ...move, kind: 'ability', departTick: 9 }
      : type === 'displace' ? { type, ...move, kind: 'knockback', source: 1, path: [from, to], departTick: 9 }
      : { type, unit: 0, tick: 9, executedBy: null };
    const p = new Playback(withEvents(fight, [event]));
    while (p.combat.tick < 24) p.step();
    const hit = p.lungeOffset(0, 8);
    expect(Math.hypot(hit.x, hit.z)).toBeGreaterThan(0);
    expect(p.lungeOffset(0, 9)).toEqual(hit);
    expect(p.lungeOffset(0, 10.5).x).toBeCloseTo(hit.x / 2, 9);
    expect(p.lungeOffset(0, 10.5).z).toBeCloseTo(hit.z / 2, 9);
    expect(p.lungeOffset(0, 12)).toEqual({ x: 0, z: 0 });
    expect(p.lungeOffset(0, 18)).toEqual({ x: 0, z: 0 });
  });

  it('still lunges at the target, at its height when the blow lands, on its hitTick, 7 ticks into the attack', () => {
    const p = new Playback(combat([placed('sam', 3, 0)], [placed('gimli', 3, 0)]));
    p.playing = false;
    while (p.combat.tick < 44 && !p.combat.isOver()) p.step();
    p.playing = true;
    let peak = { time: 0, reach: 0, toward: 0 };
    let still = true;
    while (p.time < 70) {
      p.advance(1 / (8 * 30));
      const lunge = p.lungeOffset(0);
      const reach = Math.hypot(lunge.x, lunge.z);
      const [from, to] = [p.position(0), p.position(1)];
      if (reach > peak.reach) peak = { time: p.time, reach, toward: lunge.x * (to.x - from.x) + lunge.z * (to.z - from.z) };
      if (p.time <= 49 || p.time >= 66) still &&= reach === 0;
    }
    const attack = p.combat.events.find((e) => e.type === 'attack' && e.unit === 0);
    expect(attack).toMatchObject({ tick: 46, target: 1, ranged: false, hitTick: 53 });
    expect(p.combat.events.find((e) => e.type === 'damage' && e.source === 0)).toMatchObject({ tick: 53, target: 1, kind: 'attack' });
    expect(ticksOf(p, 'attack', 0)).toEqual([46]);
    expect(peak.reach).toBeGreaterThan(0);
    expect(Math.abs(peak.time - 53)).toBeLessThanOrEqual(1 / 8 + 1e-9);
    expect(still).toBe(true);
    expect(peak.toward).toBeGreaterThan(0);
  });
});

describe('a stun', () => {
  it('plays from the tick it starts until it expires, over an attack, wrapped at the clip’s length', () => {
    const p = stunningDuel();
    expect(within(ticksOf(p, 'attack', 1), 190, 250)).toEqual([201]);
    expect(ticksOf(p, 'cast', 0)[0]).toBe(208);
    expect(stunsOf(p, 1)).toEqual([[220, 250]]);
    expect(ticksOf(p, 'cast', 1)[0]).toBe(250);
    expectFading(pose(p, 1, 221), 'stun', 1 / 30, 'attack', 20 / 30, 1 / 3);
    expectPlaying(pose(p, 1, 228), 'stun', 8 / 30);
    expectPlaying(pose(p, 1, 248), 'stun', 28 / 30 - 0.8);
    expectPlaying(pose(p, 1, 250), 'cast', 0);
    expectPlaying(pose(p, 1, 251), 'cast', 1 / 30);
  });

  it('carries on without restarting when it is extended while it lasts', () => {
    const p = doubleStun();
    expect(stunsOf(p, 2)).toEqual([
      [220, 250],
      [232, 262],
    ]);
    expect(ticksOf(p, 'attack', 2)).toContain(262);
    expect(ticksOf(p, 'attack', 2).filter((t) => t > 208 && t < 262)).toEqual([]);
    expect(ticksOf(p, 'cast', 2).filter((t) => t > 208 && t < 262)).toEqual([]);
    expectPlaying(pose(p, 2, 228), 'stun', 8 / 30);
    expectPlaying(pose(p, 2, 233), 'stun', 13 / 30);
    expectPlaying(pose(p, 2, 253), 'stun', 33 / 30 - 0.8);
    expectPlaying(pose(p, 2, 261.5), 'stun', 41.5 / 30 - 0.8);
    expectPlaying(pose(p, 2, 262), 'attack', 0);
  });

  it('carries on without restarting when another starts on the tick it ends', () => {
    const fight = withEvents(combat(PRESETS.items, PRESETS.items, 8), [stunEvent(1, 525, 537, 13)]);
    const p = finished(fight);
    expect(p.combat.state.units[1]).toMatchObject({ unitId: 'dain', team: 'A' });
    expect(startingWithin(stunsOf(p, 1), 499, 629)).toEqual([
      [525, 537],
      [537, 597],
    ]);
    expect(within(ticksOf(p, 'attack', 1), 499, 609)).toEqual([515]);
    expect(within(ticksOf(p, 'cast', 1), 499, 609)).toEqual([597]);
    expect(startingWithin(stepsOf(p, 1), 499, 609)).toEqual([]);
    expectPlaying(pose(p, 1, 535), 'stun', 10 / 30);
    expectPlaying(pose(p, 1, 536.5), 'stun', 11.5 / 30);
    expectPlaying(pose(p, 1, 537.5), 'stun', 12.5 / 30);
    expectPlaying(pose(p, 1, 596.5), 'stun', 71.5 / 30 - 2 * 0.8);
    expectPlaying(pose(p, 1, 597), 'cast', 0);
  });

  it('plays over a step that is still sliding to its hex', () => {
    const p = presets('items', 'ring', 65);
    expect(p.combat.state.units[0]).toMatchObject({ unitId: 'gimli', team: 'A' });
    expect(p.combat.state.units[13]).toMatchObject({ unitId: 'gandalf', team: 'B' });
    expect(within(ticksOf(p, 'attack', 0), 140, 290)).toEqual([144]);
    expect(within(ticksOf(p, 'cast', 0), 150, 290)).toEqual([]);
    expect(startingWithin(stepsOf(p, 0), 230, 280)).toEqual([[240, 255]]);
    expect(startingWithin(stunsOf(p, 0), 230, 280)).toEqual([[250, 310]]);
    expectFading(pose(p, 0, 251.5), 'stun', 0.05, 'move', 0.46, 0.5);
    expectPlaying(pose(p, 0, 253), 'stun', 3 / 30);
  });
});

describe('an attack or cast on the tick a stun starts', () => {
  const duel = () => combat([placed('sam', 3, 0)], [placed('dain', 3, 0)]);

  it('plays out first, an attack, and stun fades in once its clip ends', () => {
    const p = finished(withEvents(duel(), [stunEvent(0, 96, 140, 1)]));
    expect(within(ticksOf(p, 'attack', 0), 50, 150)).toEqual([96, 146]);
    expect(within(ticksOf(p, 'cast', 0), 50, 150)).toEqual([]);
    expect(stunsOf(p, 0)).toEqual([[96, 140]]);
    expectPlaying(pose(p, 0, 96), 'attack', 0);
    expectPlaying(pose(p, 0, 105), 'attack', 9 / 30);
    expectPlaying(pose(p, 0, 122.5), 'attack', 26.5 / 30);
    expectFading(pose(p, 0, 123), 'stun', 27 / 30 - 0.8, 'attack', 0.9, 0);
    expectFading(pose(p, 0, 124), 'stun', 28 / 30 - 0.8, 'attack', 0.9, 1 / 3);
    expectPlaying(pose(p, 0, 126), 'stun', 30 / 30 - 0.8);
    expectPlaying(pose(p, 0, 139.5), 'stun', 43.5 / 30 - 0.8);
    expect(pose(p, 0, 142).clip).toBe('idle');
    expectPlaying(pose(p, 0, 146), 'attack', 0);
  });

  it('plays out first, a cast, and stun fades in once its clip ends', () => {
    const p = finished(withEvents(duel(), [stunEvent(0, 253, 290, 1)]));
    expect(within(ticksOf(p, 'cast', 0), 240, 300)).toEqual([253]);
    expect(within(ticksOf(p, 'attack', 0), 250, 300)).toEqual([296]);
    expect(stunsOf(p, 0)).toEqual([[253, 290]]);
    expectPlaying(pose(p, 0, 253), 'cast', 0);
    expectPlaying(pose(p, 0, 259), 'cast', 6 / 30);
    expectPlaying(pose(p, 0, 273.5), 'cast', 20.5 / 30);
    expectFading(pose(p, 0, 274), 'stun', 21 / 30, 'cast', 0.7, 0);
    expectFading(pose(p, 0, 275), 'stun', 22 / 30, 'cast', 0.7, 1 / 3);
    expectPlaying(pose(p, 0, 279), 'stun', 26 / 30 - 0.8);
    expectPlaying(pose(p, 0, 296), 'attack', 0);
  });

  it('plays out first when the stun carries on one that ended that tick', () => {
    const p = finished(withEvents(duel(), [stunEvent(0, 248, 253, 1), stunEvent(0, 253, 290, 1)]));
    expect(within(ticksOf(p, 'attack', 0), 240, 300)).toEqual([246, 296]);
    expect(within(ticksOf(p, 'cast', 0), 240, 300)).toEqual([253]);
    expect(stunsOf(p, 0)).toEqual([
      [248, 253],
      [253, 290],
    ]);
    expectPlaying(pose(p, 0, 251), 'stun', 3 / 30);
    expectPlaying(pose(p, 0, 253), 'cast', 0);
    expectPlaying(pose(p, 0, 261), 'cast', 8 / 30);
    expectPlaying(pose(p, 0, 273.5), 'cast', 20.5 / 30);
    const fading = pose(p, 0, 275);
    expect(fading).toMatchObject({ clip: 'stun', from: { clip: 'cast' } });
    expect(fading.from?.time).toBeCloseTo(0.7, 9);
    expect(fading.weight).toBeCloseTo(1 / 3, 9);
    expectOneOf(fading.time, [27 / 30 - 0.8, 22 / 30]);
    const stunned = pose(p, 0, 278);
    expect({ clip: stunned.clip, from: stunned.from, weight: stunned.weight }).toEqual({ clip: 'stun', from: null, weight: 1 });
    expectOneOf(stunned.time, [30 / 30 - 0.8, 25 / 30 - 0.8]);
    expectPlaying(pose(p, 0, 296), 'attack', 0);
  });

  it('plays out first until its side wins, and victory fades in over it', () => {
    const fight = () => combat([placed('gimli', 2, 3, 2), placed('gimli', 4, 3, 2)], [placed('beregond', 3, 3)]);
    const p = finished(withEvents(fight(), [stunEvent(1, 157, 200, 2)]));
    expect(unitsOf(p)).toEqual(['gimli', 'gimli', 'beregond']);
    expect(within(ticksOf(p, 'attack', 1), 140, 166)).toEqual([157]);
    expect(within(ticksOf(p, 'cast', 1), 140, 166)).toEqual([]);
    expect(startingWithin(stunsOf(p, 1), 150, 200)).toEqual([[157, 200]]);
    expect(endOf(p)).toEqual({ tick: 166, outcome: 'A' });
    expectPlaying(pose(p, 1, 165.5), 'attack', 8.5 / 30);
    expectFading(pose(p, 1, 167), 'victory', 1 / 30, 'attack', 10 / 30, 1 / 3);
    expectPlaying(pose(p, 1, 178), 'victory', 12 / 30);
    expectPlaying(pose(p, 1, 186), 'victory', 0.5);
  });
});

describe('a cast a stun interrupts', () => {
  const eomerFight = () => combat(PRESETS.traits, PRESETS.stars, 21);

  function expectEomerInterrupted(p: Playback): void {
    expect(p.combat.state.units[10]).toMatchObject({ unitId: 'eomer', star: 2, team: 'B' });
    expect(p.combat.events.find((e) => e.type === 'cast' && e.unit === 10 && e.tick === 217)).toMatchObject({ ability: 'Spear thrust', releaseTick: 229 });
    expect(p.combat.events.filter((e) => e.type === 'interrupt')).toContainEqual({ type: 'interrupt', tick: 221, unit: 10, source: 6, castTick: 217 });
    expect(startingWithin(stunsOf(p, 10), 163, 303)).toEqual([[221, 281]]);
    expect(within(ticksOf(p, 'attack', 10), 217, 281)).toEqual([]);
    expect(startingWithin(stepsOf(p, 10), 215, 313)).toEqual([]);
    expect(endOf(p)).toEqual({ tick: 285, outcome: 'B' });
  }

  it('plays stun from the interrupt’s tick, fading in over the cast', () => {
    const p = finished(eomerFight());
    expectEomerInterrupted(p);
    expect(within(ticksOf(p, 'cast', 10), 163, 293)).toEqual([217, 281]);
    expectPlaying(pose(p, 10, 217), 'cast', 0);
    expectPlaying(pose(p, 10, 220.5), 'cast', 3.5 / 30);
    expectFading(pose(p, 10, 221), 'stun', 0, 'cast', 4 / 30, 0);
    expectFading(pose(p, 10, 222.5), 'stun', 1.5 / 30, 'cast', 5.5 / 30, 0.5);
    expectPlaying(pose(p, 10, 224), 'stun', 3 / 30);
    expectPlaying(pose(p, 10, 254), 'stun', 33 / 30 - 0.8);
    expectPlaying(pose(p, 10, 281), 'cast', 0);
  });

  it('doesn’t bring the interrupted cast back once the stun has ended', () => {
    const long: ClipLengths = { ...LENGTHS, cast: 5 };
    const recast = (e: CombatEvent) => e.type === 'cast' && e.unit === 10 && e.tick === 281;
    const p = finished(without(eomerFight(), recast));
    expectEomerInterrupted(p);
    expect(within(ticksOf(p, 'cast', 10), 163, 293)).toEqual([217]);
    expect(within(ticksOf(p, 'attack', 10), 281, 285)).toEqual([]);
    expect(fightPose(p, 10, long, { time: 254 })).toMatchObject({ clip: 'stun', from: null });
    const idle = (t: number) => (t / 30 + 0.37 * 10) % 2.4;
    const fading = fightPose(p, 10, long, { time: 281.5 });
    expect(fading).toMatchObject({ clip: 'idle', from: { clip: 'stun' } });
    expect(fading.time).toBeCloseTo(idle(281.5), 9);
    expect(fading.from?.time).toBeCloseTo(60.5 / 30 - 2 * 0.8, 9);
    expect(fading.weight).toBeCloseTo(0.5 / 3, 9);
    expect(fightPose(p, 10, long, { time: 284 })).toMatchObject({ clip: 'idle', from: null });
    const uninterrupted = finished(without(eomerFight(), (e) => recast(e) || e.type === 'interrupt'));
    expect(fightPose(uninterrupted, 10, long, { time: 284 })).toMatchObject({ clip: 'cast', time: 67 / 30 });
  });
});

describe('death', () => {
  it('plays from the unit’s death, over what it was doing, and holds on its last frame', () => {
    const p = walkingDuel();
    expect(ticksOf(p, 'death', 0)).toEqual([453]);
    expect(ticksOf(p, 'attack', 0).at(-1)).toBe(430);
    expect(ticksOf(p, 'cast', 0).at(-1)).toBeLessThan(430);
    expectFading(pose(p, 0, 454), 'death', 1 / 30, 'attack', 24 / 30, 1 / 3);
    expectPlaying(pose(p, 0, 459), 'death', 6 / 30);
    expectPlaying(pose(p, 0, 470), 'death', 0.4);
  });

  it('plays out by the pose time, which runs on after the afterglow, when it lasts longer', () => {
    const p = new Playback(combat([placed('sauron', 3, 3)], [placed('gimli', 3, 3), placed('gimli', 4, 3)], 2));
    while (!p.combat.isOver()) p.advance(1 / TICKS_PER_SECOND);
    expect(endOf(p)).toEqual({ tick: 493, outcome: 'B' });
    const long: ClipLengths = { ...LENGTHS, victory: 2 };
    p.advance(1.5);
    expect(p.time).toBe(523);
    expectPlaying(fightPose(p, 2, long), 'victory', 1.5);
    expectPlaying(fightPose(p, 2, long, { time: p.time }), 'victory', 1);
    p.advance(1);
    expectPlaying(fightPose(p, 2, long), 'victory', 2);
    expectPlaying(fightPose(p, 1, long), 'death', 0.4);
  });

  it('comes before a stun', () => {
    const p = presets('full', 'full', 4);
    expect(p.combat.state.units[11]).toMatchObject({ unitId: 'beregond', team: 'B' });
    expect(stunsOf(p, 11).at(-1)).toEqual([208, 268]);
    expect(ticksOf(p, 'death', 11)).toEqual([244]);
    expectFading(pose(p, 11, 244.5), 'death', 0.5 / 30, 'stun', 36.5 / 30 - 0.8, 1 / 6);
    expectPlaying(pose(p, 11, 262), 'death', 0.4);
  });
});

describe('breaking up after death', () => {
  it('starts halfway through the death clip, or at once without one', () => {
    expect(sinkDelay(LENGTHS)).toBeCloseTo(0.2, 10);
    expect(sinkDelay({ ...LENGTHS, death: 0.5 })).toBeCloseTo(0.25, 10);
    expect(sinkDelay(null)).toBe(0);
  });

  it('is what the shards wait for (effects.ts), then they fall and fade', () => {
    const p = walkingDuel();
    const fx = new Effects(p);
    expect(ticksOf(p, 'death', 0)).toEqual([453]);
    const delay = sinkDelay(LENGTHS);
    const shards = EFFECTS.shards.seconds * 30;
    expect(fx.shardsShare(0, delay, 453)).toBeLessThan(0);
    expect(fx.shardsShare(0, delay, 458.9)).toBeLessThan(0);
    expect(fx.shardsShare(0, delay, 459)).toBe(0);
    expect(fx.shardsShare(0, delay, 459 + shards / 2)).toBeCloseTo(0.5, 10);
    expect(fx.shardsShare(0, delay, 459 + shards)).toBeCloseTo(1, 10);
    expect(fx.shardsShare(0, sinkDelay(null), 453)).toBe(0);
  });
});

describe('victory', () => {
  it('plays for the living winners from the end, over what they were doing, and holds; dead winners play death', () => {
    const p = sauronSweeps();
    expect(endOf(p)).toEqual({ tick: 493, outcome: 'B' });
    expect(ticksOf(p, 'attack', 2).at(-1)).toBe(486);
    expect(ticksOf(p, 'cast', 2).at(-1)).toBeLessThan(486);
    expect(stunsOf(p, 2)).toEqual([]);
    expect(ticksOf(p, 'death', 1)).toEqual([384]);
    expect(ticksOf(p, 'death', 2)).toEqual([]);
    expectFading(pose(p, 2, 494), 'victory', 1 / 30, 'attack', 8 / 30, 1 / 3);
    expectPlaying(pose(p, 2, 497), 'victory', 4 / 30);
    expectPlaying(pose(p, 2, 512), 'victory', 0.5);
    expectPlaying(pose(p, 1, 498), 'death', 0.4);
  });

  it('holds its last frame a moment, gives way to idle, and comes back after its gap, round and round', () => {
    const p = sauronSweeps();
    expect(endOf(p)).toEqual({ tick: 493, outcome: 'B' });
    expect([VICTORY_HOLD_TICKS, VICTORY_GAP_TICKS, VICTORY_STAGGER_TICKS]).toEqual([36, 240, 9]);
    expect(victoryGap(2)).toBe(276);
    expectPlaying(pose(p, 2, 543.5), 'victory', 0.5);
    const idle = (t: number): number => (t / 30 + 0.74) % 2.4;
    expectFading(pose(p, 2, 545), 'idle', idle(545), 'victory', 0.5, 1 / 3);
    expectPlaying(pose(p, 2, 741), 'idle', idle(741));
    expectPlaying(pose(p, 2, 819.5), 'idle', idle(819.5));
    expectFading(pose(p, 2, 821), 'victory', 1 / 30, 'idle', idle(821), 1 / 3);
    expectPlaying(pose(p, 2, 828), 'victory', 8 / 30);
    expectPlaying(pose(p, 2, 870.5), 'victory', 0.5);
    expectFading(pose(p, 2, 872), 'idle', idle(872), 'victory', 0.5, 1 / 3);
    expectPlaying(pose(p, 2, 1146), 'idle', idle(1146));
    expectPlaying(pose(p, 2, 1150), 'victory', 3 / 30);
  });

  it('lifts the label as victory fades in and while it plays, and lets it down as idle fades in over it', () => {
    const p = sauronSweeps();
    const lift = (t: number): number => labelLift(fightPoseInto(newPose(), p, 2, LENGTHS, t), RISES);
    expect(lift(494)).toBeCloseTo(0.2, 9);
    expect(lift(543.5)).toBeCloseTo(0.6, 9);
    expect(lift(545)).toBeCloseTo(0.4, 9);
    expect(lift(548)).toBe(0);
    expect(lift(821)).toBeCloseTo(0.2, 9);
    expect(lift(828)).toBeCloseTo(0.6, 9);
    expect(labelLift(fightPoseInto(newPose(), p, 1, LENGTHS, 541), RISES)).toBe(0);
  });

  it('comes back at a different time for each winner', () => {
    const gaps = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(victoryGap);
    expect(new Set(gaps).size).toBe(10);
    expect(Math.min(...gaps)).toBe(VICTORY_GAP_TICKS);
    expect(Math.max(...gaps)).toBe(VICTORY_GAP_TICKS + 9 * VICTORY_STAGGER_TICKS);
  });

  it('plays once and holds with reduced motion', () => {
    const p = sauronSweeps();
    expectPlaying(pose(p, 2, 641, true), 'victory', 0.5);
    expectPlaying(pose(p, 2, 881, true), 'victory', 0.5);
  });

  it('comes before a stun', () => {
    const p = presets('full', 'items', 65);
    expect(p.combat.state.units[12]).toMatchObject({ unitId: 'aragorn', team: 'B' });
    expect(startingWithin(stunsOf(p, 12), 374, 520)).toEqual([[454, 514]]);
    expect(within([...ticksOf(p, 'attack', 12), ...ticksOf(p, 'cast', 12)], 330, 520)).toEqual([345]);
    expect(startingWithin(stepsOf(p, 12), 411, 520)).toEqual([
      [425, 440],
      [440, 455],
    ]);
    expect(dashesOf(p, 12).filter((d) => d.tick >= 374)).toEqual([]);
    expect(endOf(p)).toEqual({ tick: 483, outcome: 'B' });
    expectPlaying(pose(p, 12, 466), 'stun', 12 / 30);
    expectFading(pose(p, 12, 484), 'victory', 1 / 30, 'stun', 30 / 30 - 0.8, 1 / 3);
    expectPlaying(pose(p, 12, 494), 'victory', 11 / 30);
    expectPlaying(pose(p, 12, 502), 'victory', 0.5);
  });

  it('isn’t played by anyone after a draw', () => {
    const shirt: ItemId[] = ['mithril-shirt'];
    const p = finished(combat([placed('elrond', 3, 3, 1, shirt)], [placed('elrond', 3, 3, 1, shirt)]));
    expect(unitsOf(p)).toEqual(['elrond', 'elrond']);
    expect(endOf(p)).toEqual({ tick: 1349, outcome: 'draw' });
    expect(ticksOf(p, 'attack', 0).at(-1)).toBe(1339);
    expect(ticksOf(p, 'attack', 1).at(-1)).toBe(1339);
    expect(ticksOf(p, 'cast', 0).at(-1)).toBe(1342);
    expect(ticksOf(p, 'cast', 1).at(-1)).toBe(1342);
    expect([...stunsOf(p, 0), ...stunsOf(p, 1)]).toEqual([]);
    expectPlaying(pose(p, 0, 1359), 'cast', 17 / 30);
    expectPlaying(pose(p, 1, 1359), 'cast', 17 / 30);
  });
});

describe('fades', () => {
  it('fade a new clip in over 3 ticks, its weight rising evenly from 0 to 1, while the one before carries on', () => {
    const p = walkingDuel();
    expect(ticksOf(p, 'attack', 0).slice(0, 2)).toEqual([46, 96]);
    for (const k of [0, 0.5, 1, 1.5, 2, 2.75]) {
      expectFading(pose(p, 0, 73 + k), 'idle', (73 + k) / 30 - 2.4, 'attack', 0.9, k / 3);
    }
    expectPlaying(pose(p, 0, 73 + FADE_TICKS), 'idle', 76 / 30 - 2.4);
    for (const k of [0, 0.5, 1.5, 2.25]) expectFading(pose(p, 0, 1 + k), 'move', (k / 15) * 0.6, 'idle', (1 + k) / 30, k / 3);
  });

  it('fade the fight’s first clips in over idle, which every unit counts as playing before the fight starts', () => {
    const p = finished(combat([placed('sam', 3, 3, 1, ['elven-rope'])], [placed('gimli', 3, 3)]));
    expect(unitsOf(p)).toEqual(['sam', 'gimli']);
    expect(stunsOf(p, 1)).toEqual([[0, 90]]);
    expect(ticksOf(p, 'attack', 0)[0]).toBe(1);
    expect(ticksOf(p, 'attack', 1)[0]).toBe(90);
    for (const k of [0, 1, 1.5]) expectFading(pose(p, 1, k), 'stun', k / 30, 'idle', 0.37 + k / 30, k / 3);
    expectPlaying(pose(p, 1, 3), 'stun', 3 / 30);
    expectPlaying(pose(p, 0, 1), 'attack', 0);
    expectPlaying(pose(p, 1, 90), 'attack', 0);
  });
});

describe('reduced motion', () => {
  it('holds idle and stun on their first frame, and plays the other clips', () => {
    const p = walkingDuel();
    expectPlaying(pose(p, 0, 80, true), 'idle', 0);
    expectPlaying(pose(p, 0, 6, true), 'move', 0.2);
    expectPlaying(pose(p, 0, 50, true), 'attack', 4 / 30);
    expectPlaying(pose(p, 0, 266, true), 'cast', 13 / 30);
    expectPlaying(pose(p, 0, 459, true), 'death', 6 / 30);
    expectPlaying(pose(p, 1, 459, true), 'victory', 6 / 30);
    expectFading(pose(p, 0, 2, true), 'move', 0.04, 'idle', 0, 1 / 3);
    expectFading(pose(p, 0, 74, true), 'idle', 0, 'attack', 0.9, 1 / 3);

    const q = stunningDuel();
    expectPlaying(pose(q, 1, 228, true), 'stun', 0);
    expectFading(pose(q, 1, 221, true), 'stun', 0, 'attack', 20 / 30, 1 / 3);
    expectPlaying(pose(q, 1, 251, true), 'cast', 1 / 30);
    const r = stunnedAfterAttack();
    expectStunnedAfterAttack(r);
    expectFading(pose(r, 1, 430, true), 'idle', 0, 'stun', 0, 1 / 3);
    expectFading(pose(r, 1, 430), 'idle', 430 / 30 + 0.37 - 6 * 2.4, 'stun', 31 / 30 - 0.8, 1 / 3);
  });
});

describe('planning', () => {
  it('idles in real time, 0.37 s further on for each id, wrapped at the clip’s length', () => {
    expectPlaying(planningPose(LENGTHS, 1, 0), 'idle', 1);
    expectPlaying(planningPose(LENGTHS, 1, 3), 'idle', 2.11);
    expectPlaying(planningPose(LENGTHS, 2, 3), 'idle', 0.71);
    expectPlaying(planningPose(LENGTHS, 100.5, 7), 'idle', 2.29);
    expectPlaying(planningPose({ ...LENGTHS, idle: 1.5 }, 1, 2), 'idle', 0.24);
  });

  it('holds idle on its first frame for reduced motion', () => {
    expectPlaying(planningPose(LENGTHS, 2, 3, true), 'idle', 0);
    expectPlaying(planningPose(LENGTHS, 100.5, 7, true), 'idle', 0);
  });
});

describe('the book pose of a star-up to 3★ (viewer-spec.md sections 4, Star-up, and 5, Animation)', () => {
  const BOOK: ClipLengths = { ...LENGTHS, moment: 1.9 };

  it('plays moment from its start, at full weight, then fades into idle where idle would be', () => {
    expectPlaying(planningPose(BOOK, 10, 0, false, 0), 'moment', 0);
    expectPlaying(planningPose(BOOK, 10, 0, false, 1.2), 'moment', 1.2);
    const fading = planningPose(BOOK, 10, 0, false, 1.9 + MOMENT_FADE / 4);
    expect(fading).toMatchObject({ clip: 'idle', from: { clip: 'moment', time: 1.9 } });
    expect(fading.time).toBeCloseTo(10 % 2.4, 9);
    expect(fading.weight).toBeCloseTo(1 / 4, 9);
    expectPlaying(planningPose(BOOK, 10, 0, false, 1.9 + MOMENT_FADE), 'idle', 10 % 2.4);
  });

  it('plays idle alone with no star-up, for reduced motion, or for a model without the clip', () => {
    expectPlaying(planningPose(BOOK, 1, 0), 'idle', 1);
    expectPlaying(planningPose(BOOK, 1, 0, true, 0.5), 'idle', 0);
    expectPlaying(planningPose(LENGTHS, 1, 0, false, 0.5), 'idle', 1);
  });

  it('lifts the label clear of the pose, and brings it down as idle fades in', () => {
    const lift = (moment: number) => labelLift(planningPoseInto(newPose(), BOOK, 10, 0, false, moment), RISES);
    expect(lift(1)).toBeCloseTo(0.9, 9);
    expect(lift(1.9 + MOMENT_FADE / 3)).toBeCloseTo((0.9 * 2) / 3, 9);
    expect(lift(-1)).toBe(0);
  });

  it('is no clip a model must have to play its others', () => {
    expect(clipsNeeded(true)).not.toContain('moment');
    expect(clipsNeeded(false)).not.toContain('moment');
  });
});

describe('display time', () => {
  it('is the playback’s own unless another is given', () => {
    const p = new Playback(combat([placed('sam', 3, 0)], [placed('gimli', 3, 0)]));
    p.advance(1.505);
    expect(p.time).toBeCloseTo(45.15, 6);
    expect(fightPose(p, 0, LENGTHS)).toEqual(fightPose(p, 0, LENGTHS, { time: p.time }));
    expectPlaying(fightPose(p, 0, LENGTHS), 'move', ((p.time - 31) / 15) * 0.6);
  });

  it('gives the same poses for the same times, however playback got there: frame by frame, at any speed, paused or stepped', () => {
    const fight = () => combat([placed('ringwraith', 2, 3), placed('gandalf', 4, 3)], [placed('aragorn', 3, 3)]);
    const live = new Playback(fight());
    const units = live.combat.state.units.map((u) => u.id);
    const poses = (p: Playback, time?: number) => units.map((u) => fightPose(p, u, LENGTHS, time === undefined ? {} : { time }));
    const seen: { time: number; poses: Pose[] }[] = [];
    const speeds = [1, 0.25, 4, 2, 0.5];
    for (let frame = 0; frame < 1200; frame++) {
      live.speed = speeds[Math.floor(frame / 90) % speeds.length]!;
      if (frame % 200 === 100) {
        live.playing = false;
        const before = poses(live);
        live.advance(1 / 60);
        expect(poses(live)).toEqual(before);
        live.step();
        seen.push({ time: live.poseTime, poses: poses(live) });
        live.playing = true;
      }
      live.advance(1 / 60);
      seen.push({ time: live.poseTime, poses: poses(live) });
    }
    expect(live.combat.isOver()).toBe(true);
    const backwards = finished(fight());
    for (const { time, poses: then } of [...seen].reverse()) expect(poses(backwards, time)).toEqual(then);
    const sparse = finished(fight());
    for (const { time, poses: then } of seen.filter((_, i) => i % 7 === 3)) expect(poses(sparse, time)).toEqual(then);
  });
});

const PI = Math.PI;

function turn(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

function expectAngle(actual: number | null, expected: number): void {
  expect(actual, 'an angle').not.toBeNull();
  expect(Math.abs(turn(expected, actual ?? Number.NaN)), `${actual} should be ${expected}, give or take whole turns`).toBeLessThan(1e-9);
}

function expectOneOf(actual: number, candidates: readonly number[]): void {
  expect(candidates.some((candidate) => Math.abs(actual - candidate) < 1e-9), `${actual} should be one of ${candidates.join(', ')}`).toBe(true);
}

function expectTurningIn(actual: number | null, share: number, atStart: number, now: number, way: number): void {
  const fromStart = atStart + share * turn(atStart, way);
  const fromNow = now + share * turn(now, way);
  const off = turn(fromStart, actual ?? Number.NaN);
  const span = turn(fromStart, fromNow);
  expect(off, `${actual} should be from ${fromStart} to ${fromNow}`).toBeGreaterThanOrEqual(Math.min(0, span) - 1e-9);
  expect(off, `${actual} should be from ${fromStart} to ${fromNow}`).toBeLessThanOrEqual(Math.max(0, span) + 1e-9);
}

function playbackAt(fight: () => Combat, time: number): Playback {
  const p = new Playback(fight());
  p.playing = false;
  while (p.combat.tick < Math.floor(time) && !p.combat.isOver()) p.step();
  p.playing = true;
  if (time > p.time) p.advance((time - p.time) / TICKS_PER_SECOND);
  expect(p.time).toBeCloseTo(time, 9);
  return p;
}

function facingAt(fight: () => Combat, unit: number, time: number, target: number | null): number | null {
  const p = playbackAt(fight, time);
  expect(p.combat.state.units[unit]?.target, `unit ${unit}'s target at ${time}`).toBe(target);
  return fightFacing(p, unit, target);
}

function motionsOf(p: Playback, type: 'move' | 'dash', unit: number): { tick: number; from: Hex; to: Hex }[] {
  return p.combat.events.flatMap((e) => ((e.type === 'move' || e.type === 'dash') && e.type === type && e.unit === unit ? [{ tick: e.tick, from: e.from, to: e.to }] : []));
}

function spawnHexOf(p: Playback, unit: number): Hex | null {
  const spawn = p.combat.events.find((e) => e.type === 'spawn' && e.unit === unit);
  return spawn?.type === 'spawn' ? spawn.hex : null;
}

describe('facing', () => {
  const duel = () => combat([placed('sam', 3, 0)], [placed('dain', 3, 0)]);

  it('is the way a step goes while it moves the unit, from its from hex to its to hex, whatever the target', () => {
    const p = walkingDuel();
    expect(stepsOf(p, 0)).toEqual([
      [1, 16],
      [16, 31],
      [31, 46],
    ]);
    expect(motionsOf(p, 'move', 0)).toEqual([
      { tick: 1, from: { q: 3, r: 0 }, to: { q: 2, r: 1 } },
      { tick: 16, from: { q: 2, r: 1 }, to: { q: 1, r: 2 } },
      { tick: 31, from: { q: 1, r: 2 }, to: { q: 1, r: 3 } },
    ]);
    expect(motionsOf(p, 'move', 1)).toEqual([
      { tick: 1, from: { q: 0, r: 7 }, to: { q: 1, r: 6 } },
      { tick: 16, from: { q: 1, r: 6 }, to: { q: 1, r: 5 } },
      { tick: 31, from: { q: 1, r: 5 }, to: { q: 1, r: 4 } },
    ]);
    expectAngle(facingAt(duel, 0, 10, 1), (-5 * PI) / 6);
    expectAngle(facingAt(duel, 0, 25, 1), (-5 * PI) / 6);
    expectAngle(facingAt(duel, 0, 45.5, 1), (5 * PI) / 6);
    expectAngle(facingAt(duel, 1, 10, 0), PI / 6);
    expectAngle(facingAt(duel, 1, 45.5, 0), -PI / 6);
    const q = playbackAt(duel, 10);
    expectAngle(fightFacing(q, 0, null), (-5 * PI) / 6);
    expectAngle(fightFacing(q, 1, null), PI / 6);
  });

  it('turns evenly over the first 3 ticks of a step, the shorter way round, from the way the step before went', () => {
    for (const t of [16, 16.5, 17.5, 18.5, 20]) expectAngle(facingAt(duel, 0, t, 1), (-5 * PI) / 6);
    expectAngle(facingAt(duel, 0, 31, 1), (-5 * PI) / 6);
    expectAngle(facingAt(duel, 0, 31.75, 1), (-11 * PI) / 12);
    expectAngle(facingAt(duel, 0, 32.5, 1), PI);
    expectAngle(facingAt(duel, 0, 33.25, 1), (11 * PI) / 12);
    expectAngle(facingAt(duel, 0, 34, 1), (5 * PI) / 6);
    expectAngle(facingAt(duel, 1, 16, 0), PI / 6);
    expectAngle(facingAt(duel, 1, 16.75, 0), PI / 12);
    expectAngle(facingAt(duel, 1, 17.5, 0), 0);
    expectAngle(facingAt(duel, 1, 18.25, 0), -PI / 12);
    expectAngle(facingAt(duel, 1, 19, 0), -PI / 6);
    for (const t of [46, 47.5, 49, 60]) {
      expectAngle(facingAt(duel, 0, t, 1), (5 * PI) / 6);
      expectAngle(facingAt(duel, 1, t, 0), -PI / 6);
    }
  });

  it('turns evenly from the way to its target as a step starts, and back to its target over the 3 ticks after it', () => {
    const p = khamulRides();
    expect(spawnHexOf(p, 0)).toEqual({ q: 2, r: 3 });
    expect(dashesOf(p, 0)[0]).toEqual({ tick: 174, departTick: 185, arriveTick: 200 });
    expect(motionsOf(p, 'move', 0)).toEqual([]);
    expect(motionsOf(p, 'move', 2).slice(0, 2)).toEqual([
      { tick: 1, from: { q: 0, r: 4 }, to: { q: 1, r: 3 } },
      { tick: 185, from: { q: 1, r: 3 }, to: { q: 0, r: 4 } },
    ]);
    expect(stepsOf(p, 2)[0]).toEqual([1, 16]);
    expectAngle(facingAt(khamulRidesFight, 2, 1, 0), PI / 3);
    const q = playbackAt(khamulRidesFight, 2.5);
    expectTurningIn(fightFacing(q, 2, 0), 0.5, facing(q.position(2, 1), q.position(0, 1))!, facing(q.position(2), q.position(0))!, PI / 6);
    expectAngle(facingAt(khamulRidesFight, 2, 4, 0), PI / 6);
    expectAngle(facingAt(khamulRidesFight, 2, 15.5, 0), PI / 6);
    expectAngle(facingAt(khamulRidesFight, 2, 16, 0), PI / 6);
    expectAngle(facingAt(khamulRidesFight, 2, 16.75, 0), PI / 4);
    expectAngle(facingAt(khamulRidesFight, 2, 17.5, 0), PI / 3);
    expectAngle(facingAt(khamulRidesFight, 2, 18.25, 0), (5 * PI) / 12);
    expectAngle(facingAt(khamulRidesFight, 2, 19, 0), PI / 2);
    expectAngle(facingAt(khamulRidesFight, 2, 100, 0), PI / 2);
  });

  it("turns a model that shoots to its left, by its aim, so its shot goes at its target, but not while it steps", () => {
    const p = khamulRides();
    expect(stepsOf(p, 2)[0]).toEqual([1, 16]);
    const aimed = (t: number) => fightFacing(playbackAt(khamulRidesFight, t), 2, 0, PI / 4);
    expectAngle(aimed(1), PI / 12);
    expectAngle(aimed(4), PI / 6);
    expectAngle(aimed(15.5), PI / 6);
    expectAngle(aimed(17.5), (5 * PI) / 24);
    expectAngle(aimed(19), PI / 4);
    expectAngle(aimed(100), PI / 4);
  });

  it("turns an archer a little further, so its arrow's line, to the side of its centre, goes through its target", () => {
    const p = playbackAt(khamulRidesFight, 100);
    expect(Math.hypot(p.position(0).x - p.position(2).x, p.position(0).z - p.position(2).z)).toBeCloseTo(Math.sqrt(3));
    expectAngle(fightFacing(p, 2, 0, PI / 4, Math.sqrt(3) / 2), PI / 12);
    expectAngle(fightFacing(p, 2, 0, 0, 10), 0);
  });

  it('turns the same way around a step that a stun cuts into', () => {
    const fight = () => combat(PRESETS.full, PRESETS.stars);
    const p = finished(fight());
    expect(p.combat.state.units[14]).toMatchObject({ unitId: 'aragorn', team: 'B' });
    expect(p.combat.state.units[0]).toMatchObject({ unitId: 'gimli', team: 'A' });
    expect(motionsOf(p, 'move', 14).filter((m) => m.tick > 170 && m.tick < 268)).toEqual([{ tick: 200, from: { q: -1, r: 4 }, to: { q: 0, r: 3 } }]);
    expect(startingWithin(stepsOf(p, 14), 170, 267)).toEqual([[200, 215]]);
    expect(within(ticksOf(p, 'attack', 14), 170, 267)).toEqual([]);
    expect(within(ticksOf(p, 'cast', 14), 170, 267)).toEqual([]);
    expect(p.combat.events.filter((e) => e.type === 'displace' && e.unit === 14 && e.tick > 170 && e.tick < 268)).toEqual([]);
    expect(motionsOf(p, 'move', 0).filter((m) => m.tick < 268)).toEqual([]);
    expect(motionsOf(p, 'dash', 0).filter((m) => m.tick < 268)).toEqual([]);
    expect(spawnHexOf(p, 0)).toEqual({ q: 1, r: 3 });
    expect(startingWithin(stunsOf(p, 14), 170, 267)).toEqual([[208, 268]]);
    expectAngle(facingAt(fight, 14, 200, 0), PI / 3);
    const q = playbackAt(fight, 201.5);
    expectTurningIn(fightFacing(q, 14, 0), 0.5, facing(q.position(14, 200), q.position(0, 200))!, facing(q.position(14), q.position(0))!, PI / 6);
    expectAngle(facingAt(fight, 14, 203, 0), PI / 6);
    expectAngle(facingAt(fight, 14, 214.5, 0), PI / 6);
    expectAngle(facingAt(fight, 14, 215, 0), PI / 6);
    expectAngle(facingAt(fight, 14, 216.5, 0), PI / 3);
    expectAngle(facingAt(fight, 14, 218, 0), PI / 2);
    expectAngle(facingAt(fight, 14, 267, 0), PI / 2);
  });

  it('is the way a dash goes from 3 ticks after it sets off until it arrives, and turns back to its target over the 3 ticks after', () => {
    const leaps = () => combat([placed('merry', 2, 0), placed('bilbo', 4, 0)], [placed('gimli', 3, 0)]);
    const p = finished(leaps());
    expect(unitsOf(p)).toEqual(['merry', 'bilbo', 'gimli']);
    expect(motionsOf(p, 'dash', 0)).toEqual([{ tick: 0, from: { q: 2, r: 0 }, to: { q: 0, r: 6 } }]);
    expect(motionsOf(p, 'dash', 1)).toEqual([{ tick: 0, from: { q: 4, r: 0 }, to: { q: 1, r: 6 } }]);
    expect(dashesOf(p, 1)).toEqual([{ tick: 0, departTick: 0, arriveTick: 30 }]);
    expect(spawnHexOf(p, 2)).toEqual({ q: 0, r: 7 });
    expect(motionsOf(p, 'move', 2)).toEqual([]);
    expectAngle(facingAt(leaps, 1, 0, 2), Math.atan2(-Math.sqrt(3) / 2, -10.5));
    expectAngle(facingAt(leaps, 1, 3, 2), PI);
    expectAngle(facingAt(leaps, 1, 29.5, 2), PI);
    expectAngle(facingAt(leaps, 1, 30, 2), PI);
    expectAngle(facingAt(leaps, 1, 30.75, 2), PI + PI / 24);
    expectAngle(facingAt(leaps, 1, 31.5, 2), PI + PI / 12);
    expectAngle(facingAt(leaps, 1, 32.25, 2), PI + PI / 8);
    expectAngle(facingAt(leaps, 1, 33, 2), (-5 * PI) / 6);
    expectAngle(facingAt(leaps, 1, 34, 2), (-5 * PI) / 6);
    const dash = Math.atan2(Math.sqrt(3), -9);
    expectAngle(facingAt(leaps, 0, 0, 2), Math.atan2(1.5 * Math.sqrt(3), -10.5));
    expectAngle(facingAt(leaps, 0, 3.5, 2), dash);
    expectAngle(facingAt(leaps, 0, 30, 2), dash);
    expectAngle(facingAt(leaps, 0, 31.5, 2), dash + ((5 * PI) / 6 - dash) / 2);
    expectAngle(facingAt(leaps, 0, 33, 2), (5 * PI) / 6);
  });

  it('faces its target through an ability’s wind-up, and turns into its dash from when it sets off', () => {
    const fight = () => combat(PRESETS.archers, PRESETS.control, 1);
    const p = finished(fight());
    expect(p.combat.state.units[8]).toMatchObject({ unitId: 'grishnakh', team: 'B' });
    expect(p.combat.state.units[2]).toMatchObject({ unitId: 'faramir', team: 'A' });
    expect(p.combat.events.find((e) => e.type === 'cast' && e.unit === 8)).toMatchObject({ tick: 105, releaseTick: 116 });
    expect(motionsOf(p, 'dash', 8).map((m) => m.tick)).toEqual([0, 105]);
    expect(motionsOf(p, 'dash', 8)[1]).toEqual({ tick: 105, from: { q: 1, r: 2 }, to: { q: 4, r: 1 } });
    expect(dashesOf(p, 8)[1]).toEqual({ tick: 105, departTick: 116, arriveTick: 131 });
    expect(dashesOf(p, 8)[0]!.arriveTick).toBeLessThan(100);
    expect(motionsOf(p, 'move', 8).filter((m) => m.tick > 90 && m.tick < 131)).toEqual([]);
    expect(spawnHexOf(p, 2)).toEqual({ q: 5, r: 1 });
    expect(motionsOf(p, 'move', 2)).toEqual([]);
    expect(ticksOf(p, 'death', 8)).toEqual([137]);
    const aimed = Math.atan2(3.5 * Math.sqrt(3), 1.5);
    const dash = Math.atan2(2.5 * Math.sqrt(3), 1.5);
    const turning = dash - aimed;
    expect(turning).toBeLessThan(0);
    for (const t of [105, 108, 113, 115.5, 116]) expectAngle(facingAt(fight, 8, t, 2), aimed);
    expectAngle(facingAt(fight, 8, 117, 2), aimed + turning / 3);
    expectAngle(facingAt(fight, 8, 117.5, 2), aimed + turning / 2);
    expectAngle(facingAt(fight, 8, 125, 2), dash);
    expect(fightFacing(playbackAt(fight, 137), 8, 0)).toBeNull();
  });

  it('is towards its target otherwise, from its position to the target’s, without the lunge', () => {
    const p = gandalfStuns();
    expect([0, 1, 2].map((unit) => spawnHexOf(p, unit))).toEqual([
      { q: 1, r: 3 },
      { q: 3, r: 3 },
      { q: 1, r: 4 },
    ]);
    expect([0, 1, 2].flatMap((unit) => [...motionsOf(p, 'move', unit), ...motionsOf(p, 'dash', unit)])).toEqual([]);
    expectAngle(facingAt(gandalfStunsFight, 1, 100, 2), (-2 * PI) / 3);
    expectAngle(facingAt(gandalfStunsFight, 0, 100, 2), (5 * PI) / 6);
    expect(p.combat.events.find((e) => e.type === 'attack' && e.unit === 2 && e.tick === 44)).toMatchObject({ target: 0, ranged: false, hitTick: 51 });
    const q = playbackAt(gandalfStunsFight, 51);
    const lunge = q.lungeOffset(2);
    expect(Math.hypot(lunge.x, lunge.z)).toBeGreaterThan(0.1);
    expect(q.combat.state.units[1]?.target).toBe(2);
    expectAngle(fightFacing(q, 1, 2), (-2 * PI) / 3);
    const lunging = facing(q.position(1), { x: q.position(2).x + lunge.x, z: q.position(2).z + lunge.z })!;
    expect(Math.abs(turn((-2 * PI) / 3, lunging))).toBeGreaterThan(0.05);
  });

  it('has nowhere to face without a target, with the target in its own place, or once dead', () => {
    const start = playbackAt(duel, 0.5);
    expect(start.combat.state.units.map((u) => u.target)).toEqual([null, null]);
    expect(fightFacing(start, 0, null)).toBeNull();
    expect(fightFacing(start, 1, null)).toBeNull();
    const q = playbackAt(gandalfStunsFight, 100);
    expect(fightFacing(q, 1, null)).toBeNull();
    expect(fightFacing(q, 1, 1)).toBeNull();
    const k = khamulRides();
    expect(ticksOf(k, 'death', 0)).toEqual([279]);
    expect(dashesOf(k, 0)[0]?.arriveTick).toBe(200);
    expect(motionsOf(k, 'move', 1).at(-1)).toEqual({ tick: 185, from: { q: 1, r: 4 }, to: { q: 0, r: 5 } });
    expect(motionsOf(k, 'move', 0)).toEqual([]);
    expectAngle(facingAt(khamulRidesFight, 1, 278.5, 0), (-5 * PI) / 6);
    expectAngle(facingAt(khamulRidesFight, 0, 278.5, 1), PI / 6);
    expect(fightFacing(playbackAt(khamulRidesFight, 279), 0, 1)).toBeNull();
    expect(fightFacing(playbackAt(khamulRidesFight, 290), 0, 1)).toBeNull();
    expect(ticksOf(walkingDuel(), 'death', 0)).toEqual([453]);
    expectAngle(facingAt(duel, 0, 452.5, 1), (5 * PI) / 6);
    expect(fightFacing(playbackAt(duel, 453), 0, 1)).toBeNull();
    expect(fightFacing(playbackAt(duel, 466), 0, 1)).toBeNull();
  });

  it('gives the same angle at a display time however playback got there: frame by frame, at any speed, paused or stepped', () => {
    const live = new Playback(khamulRidesFight());
    const units = live.combat.state.units.map((u) => u.id);
    const angles = (p: Playback) => units.map((u) => fightFacing(p, u, p.combat.state.units[u]?.target ?? null));
    const seen: { time: number; angles: (number | null)[] }[] = [];
    const speeds = [1, 0.25, 4, 2, 0.5];
    for (let frame = 0; frame < 400; frame++) {
      live.speed = speeds[Math.floor(frame / 90) % speeds.length]!;
      if (frame % 200 === 100) {
        live.playing = false;
        const before = angles(live);
        live.advance(1 / 47);
        expect(angles(live)).toEqual(before);
        live.step();
        live.playing = true;
      }
      live.advance(1 / 47);
      seen.push({ time: live.time, angles: angles(live) });
    }
    expect(live.combat.isOver()).toBe(true);
    const sampled = seen.filter(({ time }, i) => i % 5 === 2 && Math.abs(time - Math.round(time)) > 1e-6);
    expect(sampled.length).toBeGreaterThan(40);
    for (const { time, angles: then } of sampled) {
      const now = angles(playbackAt(khamulRidesFight, time));
      now.forEach((angle, i) => {
        const before = then[i];
        if (before === null || before === undefined) expect(angle, `unit ${i} at ${time}`).toBeNull();
        else expectAngle(angle, before);
      });
    }
  });
});

function without(fight: Combat, drop: (e: CombatEvent) => boolean): Combat {
  const events: CombatEvent[] = fight.events.filter((e) => !drop(e));
  return {
    get tick() {
      return fight.tick;
    },
    get state() {
      return fight.state;
    },
    get events() {
      return events;
    },
    step() {
      const stepped = fight.step().filter((e) => !drop(e));
      events.push(...stepped);
      return stepped;
    },
    isOver: () => fight.isOver(),
    result: () => fight.result(),
  };
}

function withEvents(fight: Combat, extras: readonly CombatEvent[], beforeAttack = false): Combat {
  const events: CombatEvent[] = [...fight.events];
  return {
    get tick() {
      return fight.tick;
    },
    get state() {
      return fight.state;
    },
    get events() {
      return events;
    },
    step() {
      const stepped = fight.step();
      for (const extra of extras) {
        if (extra.tick !== fight.tick) continue;
        const unit = 'unit' in extra ? extra.unit : 'target' in extra ? extra.target : null;
        const attack = stepped.findIndex((e) => e.type === 'attack' && e.unit === unit);
        stepped.splice(beforeAttack && attack >= 0 ? attack : stepped.length, 0, extra);
      }
      events.push(...stepped);
      return stepped;
    },
    isOver: () => fight.isOver(),
    result: () => fight.result(),
  };
}
