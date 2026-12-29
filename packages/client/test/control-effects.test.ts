import { TICKS_PER_SECOND, createCombat, type Combat, type CombatEvent, type DisplaceEvent } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { fightFacing, fightPose, type ClipLengths, type Pose } from '../src/animation.js';
import { fightBoards, type BoardChoice } from '../src/boards.js';
import { Effects, abilityLook, type ThrownState } from '../src/effects.js';
import { hexToWorld, type Point } from '../src/layout.js';
import { ABILITY_LOOKS, EFFECTS } from '../src/look.js';
import { Playback, facing } from '../src/playback.js';

const T = TICKS_PER_SECOND;

const LENGTHS: ClipLengths = { idle: 2.4, move: 0.6, attack: 0.9, cast: 0.7, stun: 0.8, death: 0.4, victory: 0.5 };

function fight(a: BoardChoice, b: BoardChoice, seed: number, wrap: (combat: Combat) => Combat = (c) => c): { p: Playback; fx: Effects } {
  const p = new Playback(wrap(createCombat({ seed, stage: 2, teams: fightBoards(a, b, seed) })));
  p.playing = false;
  return { p, fx: new Effects(p) };
}

function stepTo(p: Playback, fx: Effects, tick: number): void {
  while (p.combat.tick < tick && !p.combat.isOver()) p.step();
  p.time = Math.max(p.time, tick);
  fx.update();
}

function withEvents(added: readonly CombatEvent[]): (fight: Combat) => Combat {
  return (fight) => {
    const events = [...fight.events];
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
        stepped.push(...added.filter((e) => e.tick === fight.tick));
        events.push(...stepped);
        return stepped;
      },
      isOver: () => fight.isOver(),
      result: () => fight.result(),
    };
  };
}

const at = (q: number, r: number): Point => hexToWorld({ q, r });

function between(a: Point, b: Point, share: number): Point {
  return { x: a.x + (b.x - a.x) * share, z: a.z + (b.z - a.z) * share };
}

function expectNear(actual: Point, expected: Point): void {
  expect(actual.x).toBeCloseTo(expected.x, 6);
  expect(actual.z).toBeCloseTo(expected.z, 6);
}

function displaces(p: Playback): DisplaceEvent[] {
  return p.combat.events.filter((e): e is DisplaceEvent => e.type === 'displace');
}

function controlFight(): { p: Playback; fx: Effects } {
  return fight('control', 'rohirrim', 16);
}

function knockedMidMoveFight(): { p: Playback; fx: Effects } {
  return fight('full', 'control', 3);
}

function swappedMidMoveFight(): { p: Playback; fx: Effects } {
  return fight('rohirrim', 'ring', 6);
}

function silencedDeathFight(): { p: Playback; fx: Effects } {
  return fight('control', 'tanks', 165);
}

describe('displacement playback', () => {
  it('carries a knocked-back unit from where it is drawn part-way through a move, taking over from it', () => {
    const { p, fx } = knockedMidMoveFight();
    stepTo(p, fx, 292);
    expect(p.combat.events).toContainEqual({ type: 'move', tick: 286, unit: 3, from: { q: -1, r: 6 }, to: { q: 0, r: 6 }, arriveTick: 301 });
    expect(displaces(p).at(-1)).toEqual({ type: 'displace', tick: 292, unit: 3, source: 13, kind: 'knockback', path: [{ q: 0, r: 6 }, { q: 0, r: 7 }], departTick: 292, arriveTick: 297 });
    const drawn = between(at(-1, 6), at(0, 6), 6 / 15);
    expectNear(p.position(3, 292), drawn);
    expectNear(p.position(3, 294.5), between(drawn, at(0, 7), 0.5));
    expectNear(p.position(3, 297), at(0, 7));
    expectNear(p.position(3, 300), at(0, 7));
  });

  it('goes through each hex of a knockback’s path at an even pace', () => {
    const { p, fx } = controlFight();
    stepTo(p, fx, 299);
    expect(displaces(p).at(-1)).toMatchObject({ unit: 11, source: 4, kind: 'knockback', path: [{ q: 1, r: 2 }, { q: 0, r: 2 }, { q: -1, r: 2 }], arriveTick: 309 });
    expectNear(p.position(11, 299), at(1, 2));
    expectNear(p.position(11, 304), at(0, 2));
    expectNear(p.position(11, 306.5), between(at(0, 2), at(-1, 2), 0.5));
    expectNear(p.position(11, 309), at(-1, 2));
  });

  it('carries both units of a swap to each other’s hexes, one from part-way through its move', () => {
    const { p, fx } = swappedMidMoveFight();
    stepTo(p, fx, 214);
    expect(displaces(p).filter((e) => e.tick === 214)).toEqual([
      { type: 'displace', tick: 214, unit: 0, source: 0, kind: 'swap', path: [{ q: 1, r: 3 }, { q: 1, r: 2 }], departTick: 214, arriveTick: 219 },
      { type: 'displace', tick: 214, unit: 3, source: 0, kind: 'swap', path: [{ q: 2, r: 2 }, { q: 1, r: 3 }], departTick: 214, arriveTick: 219 },
    ]);
    const drawn = between(at(1, 2), at(2, 2), 5 / 15);
    expectNear(p.position(3, 214), drawn);
    expectNear(p.position(3, 216.5), between(drawn, at(1, 3), 0.5));
    expectNear(p.position(3, 219), at(1, 3));
    expectNear(p.position(0, 216.5), between(at(1, 3), at(1, 2), 0.5));
    expectNear(p.position(0, 219), at(1, 2));
  });

  it('carries a thrown unit across the ground with the lob, from its release to its landing', () => {
    const { p, fx } = controlFight();
    stepTo(p, fx, 217);
    expect(displaces(p).at(-1)).toEqual({ type: 'displace', tick: 217, unit: 8, source: 1, kind: 'throw', path: [{ q: 1, r: 4 }, { q: 2, r: 4 }], departTick: 217, arriveTick: 240 });
    expectNear(p.position(8, 228.5), between(at(1, 4), at(2, 4), 0.5));
    expectNear(p.position(8, 240), at(2, 4));
  });

  it('sets a dash off from where its caster was displaced to in its wind-up, on the same ticks', () => {
    const knock: DisplaceEvent = { type: 'displace', tick: 148, unit: 5, source: 9, kind: 'knockback', path: [{ q: 0, r: 6 }, { q: -1, r: 6 }], departTick: 148, arriveTick: 153 };
    const { p, fx } = fight('control', 'rohirrim', 5, withEvents([knock]));
    stepTo(p, fx, 154);
    expect(p.combat.events).toContainEqual({ type: 'dash', tick: 143, unit: 5, from: { q: 0, r: 6 }, to: { q: 0, r: 5 }, departTick: 154, arriveTick: 159, kind: 'ability' });
    expectNear(p.position(5, 150.5), between(at(0, 6), at(-1, 6), 0.5));
    expectNear(p.position(5, 153.5), at(-1, 6));
    expectNear(p.position(5, 154), at(-1, 6));
    expectNear(p.position(5, 156.5), between(at(-1, 6), at(0, 5), 0.5));
    expectNear(p.position(5, 159), at(0, 5));
  });

  it('sets a dash off from where the displacement has carried its caster by then, if it is still on its way', () => {
    const knock: DisplaceEvent = { type: 'displace', tick: 150, unit: 5, source: 9, kind: 'knockback', path: [{ q: 0, r: 6 }, { q: -1, r: 6 }], departTick: 150, arriveTick: 158 };
    const { p, fx } = fight('control', 'rohirrim', 5, withEvents([knock]));
    stepTo(p, fx, 154);
    const set = between(at(0, 6), at(-1, 6), 4 / 8);
    expectNear(p.position(5, 154), set);
    expectNear(p.position(5, 156.5), between(set, at(0, 5), 0.5));
  });
});

describe('displacement clips and facing', () => {
  it('plays stun while knocked back, and keeps the way it faced as it was struck', () => {
    const { p, fx } = knockedMidMoveFight();
    stepTo(p, fx, 302);
    const pose = (time: number): Pose => fightPose(p, 3, LENGTHS, { time });
    expect(pose(291).clip).toBe('move');
    expect(pose(293)).toMatchObject({ clip: 'stun', from: { clip: 'move' } });
    expect(pose(296)).toMatchObject({ clip: 'stun', from: null, weight: 1 });
    expect(pose(296).time).toBeCloseTo(4 / T, 9);
    expect(pose(299).clip).not.toBe('stun');
    expect(p.history(3).stuns).toEqual([]);
    const stepping = facing(at(-1, 6), at(0, 6))!;
    for (const time of [292.5, 294, 296.5]) {
      p.time = time;
      expect(fightFacing(p, 3, p.combat.state.units[3]!.target)).toBeCloseTo(stepping, 9);
    }
    expect(facing(at(0, 6), at(0, 7))).not.toBeCloseTo(stepping, 3);
  });

  it('plays stun for a thrown unit through its flight', () => {
    const { p, fx } = controlFight();
    stepTo(p, fx, 245);
    expect(fightPose(p, 8, LENGTHS, { time: 230 }).clip).toBe('stun');
    expect(fightPose(p, 8, LENGTHS, { time: 239 }).clip).toBe('stun');
  });

  it('plays move at a dash’s pace for both units of a swap, cutting in, and faces the way each goes', () => {
    const { p, fx } = controlFight();
    stepTo(p, fx, 217);
    expect(displaces(p).filter((e) => e.tick === 204).map((e) => [e.unit, e.kind, e.arriveTick])).toEqual([
      [7, 'swap', 214],
      [9, 'swap', 214],
    ]);
    expect(fightPose(p, 7, LENGTHS, { time: 197 }).clip).toBe('cast');
    for (const unit of [7, 9]) {
      expect(fightPose(p, unit, LENGTHS, { time: 204 })).toMatchObject({ clip: 'move', from: null, weight: 1, time: 0 });
      expect(fightPose(p, unit, LENGTHS, { time: 208 }).time).toBeCloseTo((2 * 4) / T, 9);
    }
    p.time = 209;
    expect(fightFacing(p, 9, p.combat.state.units[9]!.target)).toBeCloseTo(facing(at(0, 4), at(1, 5))!, 9);
    expect(fightFacing(p, 7, p.combat.state.units[7]!.target)).toBeCloseTo(facing(at(1, 5), at(0, 4))!, 9);
  });
});

describe('displacement effects', () => {
  it('kicks dust up behind a knocked-back unit until just after it arrives, and skips its hit’s push', () => {
    const { p, fx } = knockedMidMoveFight();
    stepTo(p, fx, 292);
    const dust = fx.knockDust.find((d) => d.unit === 3)!;
    expect(dust).toMatchObject({ start: 292, arrive: 297 });
    expect(dust.end).toBeCloseTo(297 + EFFECTS.knockback.fade * T, 9);
    const hit = fx.hits.find((h) => h.target === 3 && h.start === 292)!;
    expect(hit).toMatchObject({ source: 13, push: false });
    p.time = 293;
    const state = fx.hitInto({ x: 0, z: 0, squash: 0 }, 3);
    expect([state.x, state.z]).toEqual([0, 0]);
    expect(state.squash).toBeGreaterThan(0);
    stepTo(p, fx, 310);
    expect(fx.knockDust).not.toContain(dust);
  });

  it('trails a faint ribbon in the ability’s colour after each unit of a swap', () => {
    const { p, fx } = controlFight();
    stepTo(p, fx, 204);
    const ribbons = fx.ribbons.filter((r) => r.swap);
    expect(ribbons.map((r) => [r.unit, r.start, r.arrive, r.colour])).toEqual([
      [7, 204, 214, ABILITY_LOOKS.sam!.colour],
      [9, 204, 214, ABILITY_LOOKS.sam!.colour],
    ]);
  });

  it('flies a thrown unit in the lob’s arc in place of the boulder, tumbling, and hides the thrower’s boulder', () => {
    const { p, fx } = controlFight();
    stepTo(p, fx, 216);
    const boulder = fx.missiles.find((m) => m.from === 1 && m.lob)!;
    expect(boulder).toMatchObject({ start: 217, end: 240, kind: 'stone' });
    expect(fx.boulderHidden(1, 201.5)).toBe(false);
    expect(fx.boulderHidden(1, 202)).toBe(true);
    expect(fx.boulderHidden(1, 216.5)).toBe(true);
    stepTo(p, fx, 217);
    expect(fx.missiles).not.toContain(boulder);
    expect(fx.thrown).toEqual([{ start: 217, end: 240, unit: 8, source: 1, colour: abilityLook('treebeard').colour }]);
    const flying: ThrownState = { lift: 0, tumble: 0, way: 0 };
    expect(fx.thrownInto(flying, 8, 228.5)).toBe(true);
    expect(flying.lift).toBeCloseTo(EFFECTS.lob.arc, 9);
    expect(flying.tumble).toBeCloseTo(Math.PI * EFFECTS.throw.tumble, 9);
    expect(flying.way).toBeCloseTo(facing(at(1, 4), at(2, 4))!, 9);
    expect(fx.thrownInto(flying, 8, 217)).toBe(true);
    expect(flying.lift).toBe(0);
    expect(fx.thrownInto(flying, 8, 240)).toBe(false);
    expect(fx.thrownInto(flying, 1, 228.5)).toBe(false);
    expect(fx.boulderHidden(1, 218)).toBe(true);
    expect(fx.boulderHidden(1, 217 + EFFECTS.throw.hideBoulder * T)).toBe(false);
    stepTo(p, fx, 240);
    expect(fx.bursts.some((b) => b.heart && b.start === 240)).toBe(true);
  });

  it('flies the boulder when no unit is thrown, and flares at a Hobbit’s feet as it shrugs off a throw or knockback', () => {
    const { p, fx } = fight('control', 'random', 2731);
    stepTo(p, fx, 211);
    expect(p.combat.events.filter((e) => e.type === 'shrug')).toEqual([
      { type: 'shrug', tick: 211, unit: 7, source: 1, status: 'throw', left: 0 },
      { type: 'shrug', tick: 211, unit: 8, source: 4, status: 'knockback', left: 0 },
    ]);
    expect(displaces(p).filter((e) => e.unit === 7 && e.kind === 'throw')).toEqual([]);
    expect(fx.thrown).toEqual([]);
    expect(fx.missiles.filter((m) => m.from === 1 && m.lob)).toEqual([expect.objectContaining({ start: 211, end: 234 })]);
    expect(fx.boulderHidden(1, 210)).toBe(false);
    expect(fx.boulderHidden(1, 212)).toBe(false);
    expect(fx.shrugFlares).toEqual([
      expect.objectContaining({ start: 211, unit: 7, source: 1, feet: true }),
      expect.objectContaining({ start: 211, unit: 8, source: 4, feet: true }),
    ]);
    expect(displaces(p).filter((e) => e.unit === 8 && e.kind === 'knockback')).toEqual([]);
  });

  it('flares at a Hobbit’s head as it shrugs off a taunt', () => {
    const { p, fx } = controlFight();
    stepTo(p, fx, 155);
    expect(fx.shrugFlares.map((f) => [f.unit, f.feet])).toEqual([
      [7, false],
      [9, false],
    ]);
  });
});

describe('status marks', () => {
  it('seals a silenced unit’s head while its silence lasts, ending it as it dies', () => {
    const { p, fx } = silencedDeathFight();
    stepTo(p, fx, 199);
    expect(p.combat.events).toContainEqual(expect.objectContaining({ type: 'status', tick: 199, target: 7, status: 'silence', expiresTick: 289 }));
    expect(fx.seals).toEqual([{ start: 199, end: 289, unit: 7 }]);
    expect(p.combat.state.units[7]!.statuses.has('silence')).toBe(true);
    stepTo(p, fx, 203);
    expect(fx.seals[0]!.end).toBeCloseTo(203 + EFFECTS.silence.grow * T, 9);
  });

  it('draws a taunt’s line while combat.state gives the unit its taunter, ending as the taunt does', () => {
    const { p, fx } = controlFight();
    stepTo(p, fx, 154);
    expect([8, 10, 11].map((u) => fx.taunterOf(u))).toEqual([null, null, null]);
    stepTo(p, fx, 155);
    expect([7, 8, 9, 10, 11].map((u) => fx.taunterOf(u))).toEqual([null, 0, null, 0, 0]);
    stepTo(p, fx, 214);
    expect(fx.taunterOf(10)).toBe(0);
    stepTo(p, fx, 215);
    expect([8, 10, 11].map((u) => fx.taunterOf(u))).toEqual([null, null, null]);
  });

  it('ends a taunt’s line early as its taunter dies', () => {
    const { p, fx } = fight('control', 'random', 5);
    stepTo(p, fx, 213);
    const taunted = p.combat.state.units.filter((u) => fx.taunterOf(u.id) === 0).map((u) => u.id);
    expect(taunted.length).toBeGreaterThan(0);
    stepTo(p, fx, 214);
    expect(p.combat.state.units[0]!.alive).toBe(false);
    expect(taunted.map((u) => fx.taunterOf(u))).toEqual(taunted.map(() => null));
  });

  it('moves a taunt’s line to a newer taunter, and pulses it only without reduced motion', () => {
    const units = [0, 1, 2].map((id) => ({ id, alive: true, taunter: null as number | null }));
    const p = { combat: { events: [], tick: 0, state: { units } }, time: 0, history: () => ({ steps: [], death: null }) } as unknown as Playback;
    const fx = new Effects(p);
    units[2]!.taunter = 1;
    expect(fx.taunterOf(2)).toBe(1);
    units[2]!.taunter = 0;
    expect(fx.taunterOf(2)).toBe(0);
    units[0]!.alive = false;
    expect(fx.taunterOf(2)).toBe(null);
    const pulses = [0, 5, 10, 15].map((t) => fx.tauntPulse(t));
    expect(new Set(pulses).size).toBeGreaterThan(1);
    fx.still = true;
    expect([0, 5, 10, 15].map((t) => fx.tauntPulse(t))).toEqual([1, 1, 1, 1]);
  });
});

describe('execute', () => {
  it('slashes an executed unit in the executor’s ability colour, with dark-red sparks, a hit-stop and its bar’s chunk', () => {
    const { p, fx } = fight('control', 'rohirrim', 1);
    stepTo(p, fx, 159);
    expect(p.combat.events.filter((e) => e.type === 'death' && e.tick === 159)).toEqual([{ type: 'death', tick: 159, unit: 9, executedBy: 5 }]);
    expect(fx.slashes).toEqual([expect.objectContaining({ start: 159, unit: 9, executor: 5, colour: ABILITY_LOOKS.grishnakh!.colour })]);
    expect(fx.bursts).toContainEqual(expect.objectContaining({ start: 159, unit: 9, colour: EFFECTS.execute.sparks, count: EFFECTS.execute.count }));
    expect(fx.hitStops).toContainEqual(expect.objectContaining({ start: 159, units: [5, 9] }));
    expect(fx.shakes.filter((s) => s.start === 159)).toEqual([]);
    expect(fx.poseTime(5, 160)).toBe(159);
    const hold = EFFECTS.drain.hold * T;
    expect(fx.executeDrain(9, 159)).toBe(1);
    expect(fx.executeDrain(9, 159 + hold - 0.5)).toBe(1);
    expect(fx.executeDrain(9, 159 + hold + (EFFECTS.drain.seconds * T) / 2)).toBeCloseTo(0.5, 9);
    expect(fx.executeDrain(9, 159 + hold + EFFECTS.drain.seconds * T)).toBe(-1);
    expect(fx.executeDrain(5, 159)).toBe(-1);
    fx.still = true;
    expect(fx.poseTime(5, 160)).toBe(160);
    expect(fx.slashes.length).toBe(1);
  });

  it('marks a death without executedBy as no execute', () => {
    const { p, fx } = controlFight();
    stepTo(p, fx, 137);
    expect(p.combat.events).toContainEqual({ type: 'death', tick: 137, unit: 5, executedBy: null });
    expect(fx.slashes).toEqual([]);
    expect(fx.executeDrain(5, 137)).toBe(-1);
  });
});

describe('frames between ticks', () => {
  it('keeps the A2 lists from frame to frame between ticks', () => {
    const { p, fx } = controlFight();
    stepTo(p, fx, 230);
    const lists = [fx.knockDust, fx.thrown, fx.slashes, fx.seals, fx.ribbons];
    const lengths = lists.map((l) => l.length);
    p.time = 230.4;
    fx.update();
    [fx.knockDust, fx.thrown, fx.slashes, fx.seals, fx.ribbons].forEach((list, i) => {
      expect(list).toBe(lists[i]);
      expect(list.length).toBe(lengths[i]);
    });
  });
});
