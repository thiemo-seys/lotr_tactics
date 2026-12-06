// Slice A2's control effects in the viewer (docs/viewer-spec.md sections 4 and 5): displacements carrying units
// along their paths (playback.ts), the clips and facing they play (animation.ts), and the marks they leave
// (effects.ts): knockback dust, swap ribbons, a thrown unit in place of the boulder, the silence's seal, the taunt's
// line, the execute's slash and a shrug's flare at the head or the feet. The fights are real ones from presets, and
// each test first pins the events it relies on, so a change in the sim fails there rather than as a wrong drawing.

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

/** A fight between two boards, with its effects, stepped by hand. */
function fight(a: BoardChoice, b: BoardChoice, seed: number, wrap: (combat: Combat) => Combat = (c) => c): { p: Playback; fx: Effects } {
  const p = new Playback(wrap(createCombat({ seed, stage: 2, teams: fightBoards(a, b, seed) })));
  p.playing = false;
  return { p, fx: new Effects(p) };
}

/** Steps a fight to a tick, with display time on it. */
function stepTo(p: Playback, fx: Effects, tick: number): void {
  while (p.combat.tick < tick && !p.combat.isOver()) p.step();
  p.time = Math.max(p.time, tick);
  fx.update();
}

/** The fight, with events added after the sim's own on their ticks, which the sim's state doesn't know of. */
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

/**
 * The control preset against the rohirrim preset, seed 4: 0 Boromir, 1 Treebeard, 2 Théoden, 3 Sam, 4 Sauron,
 * 5 Grishnákh, 6 the Ringwraith (team A); 7 Sam, 8 Háma, 9 Merry, 10 Théoden, 11 Aragorn, 12 Éomer, 13 Legolas
 * (team B). All seven of slice A2's abilities are cast.
 */
function controlFight(): { p: Playback; fx: Effects } {
  return fight('control', 'rohirrim', 4);
}

describe('displacement playback', () => {
  it('carries a knocked-back unit from where it is drawn part-way through a move, taking over from it', () => {
    const { p, fx } = controlFight();
    stepTo(p, fx, 237);
    // Grishnákh steps from (-1, 6) to (-1, 5) from 232 to 247; Théoden's charge knocks him back to (-2, 6) on 237.
    expect(p.combat.events).toContainEqual({ type: 'move', tick: 232, unit: 5, from: { q: -1, r: 6 }, to: { q: -1, r: 5 }, arriveTick: 247 });
    expect(displaces(p).at(-1)).toEqual({ type: 'displace', tick: 237, unit: 5, source: 10, kind: 'knockback', path: [{ q: -1, r: 5 }, { q: -2, r: 6 }], departTick: 237, arriveTick: 242 });
    const drawn = between(at(-1, 6), at(-1, 5), 5 / 15);
    expectNear(p.position(5, 237), drawn);
    expectNear(p.position(5, 239.5), between(drawn, at(-2, 6), 0.5));
    expectNear(p.position(5, 242), at(-2, 6));
    expectNear(p.position(5, 246), at(-2, 6));
  });

  it('goes through each hex of a knockback’s path at an even pace', () => {
    const { p, fx } = controlFight();
    stepTo(p, fx, 299);
    // Sauron's Sweep knocks Théoden (10) 2 hexes, from (2, 2) through (1, 2) to (0, 2), from 299 to 309.
    expect(displaces(p).at(-1)).toMatchObject({ unit: 10, source: 4, kind: 'knockback', path: [{ q: 2, r: 2 }, { q: 1, r: 2 }, { q: 0, r: 2 }], arriveTick: 309 });
    expectNear(p.position(10, 299), at(2, 2));
    expectNear(p.position(10, 304), at(1, 2));
    expectNear(p.position(10, 306.5), between(at(1, 2), at(0, 2), 0.5));
    expectNear(p.position(10, 309), at(0, 2));
  });

  it('carries both units of a swap to each other’s hexes, one from part-way through its move', () => {
    const { p, fx } = controlFight();
    stepTo(p, fx, 284);
    // Sam (3) swaps with Grishnákh (5) on 284, both arriving on 289; Grishnákh is stepping from (-1, 5) to (-1, 4)
    // from 277 to 292.
    expect(displaces(p).filter((e) => e.tick === 284)).toEqual([
      { type: 'displace', tick: 284, unit: 3, source: 3, kind: 'swap', path: [{ q: -2, r: 6 }, { q: -1, r: 5 }], departTick: 284, arriveTick: 289 },
      { type: 'displace', tick: 284, unit: 5, source: 3, kind: 'swap', path: [{ q: -1, r: 4 }, { q: -2, r: 6 }], departTick: 284, arriveTick: 289 },
    ]);
    const drawn = between(at(-1, 5), at(-1, 4), 7 / 15);
    expectNear(p.position(5, 284), drawn);
    expectNear(p.position(5, 286.5), between(drawn, at(-2, 6), 0.5));
    expectNear(p.position(5, 289), at(-2, 6));
    expectNear(p.position(3, 286.5), between(at(-2, 6), at(-1, 5), 0.5));
    expectNear(p.position(3, 289), at(-1, 5));
  });

  it('carries a thrown unit across the ground with the lob, from its release to its landing', () => {
    const { p, fx } = controlFight();
    stepTo(p, fx, 267);
    expect(displaces(p).at(-1)).toEqual({ type: 'displace', tick: 267, unit: 8, source: 1, kind: 'throw', path: [{ q: 1, r: 3 }, { q: 1, r: 2 }], departTick: 267, arriveTick: 290 });
    expectNear(p.position(8, 278.5), between(at(1, 3), at(1, 2), 0.5));
    expectNear(p.position(8, 290), at(1, 2));
  });

  it('sets a dash off from where its caster was displaced to in its wind-up, on the same ticks', () => {
    // The control preset against the rohirrim preset, seed 5: Grishnákh (5) casts Sneak on 143, to dash from (0, 6)
    // to (0, 5) from 154 to 159. Here something knocks him to (-1, 6) on 148, arriving on 153, before he sets off.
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
    const { p, fx } = controlFight();
    stepTo(p, fx, 250);
    const pose = (time: number): Pose => fightPose(p, 5, LENGTHS, { time });
    // Stepping before, then `stun` fading in over the move from 237 until it arrives on 242.
    expect(pose(236).clip).toBe('move');
    expect(pose(238)).toMatchObject({ clip: 'stun', from: { clip: 'move' } });
    expect(pose(241)).toMatchObject({ clip: 'stun', from: null, weight: 1 });
    expect(pose(241).time).toBeCloseTo(4 / T, 9);
    expect(pose(244).clip).not.toBe('stun');
    expect(p.history(5).stuns).toEqual([]);
    // Facing: the way it was stepping, not the way it is pushed.
    const stepping = facing(at(-1, 6), at(-1, 5))!;
    for (const time of [237.5, 239, 241.5]) {
      p.time = time;
      expect(fightFacing(p, 5, p.combat.state.units[5]!.target)).toBeCloseTo(stepping, 9);
    }
    expect(facing(at(-1, 5), at(-2, 6))).not.toBeCloseTo(stepping, 3);
  });

  it('plays stun for a thrown unit through its flight', () => {
    const { p, fx } = controlFight();
    stepTo(p, fx, 295);
    expect(fightPose(p, 8, LENGTHS, { time: 280 }).clip).toBe('stun');
    expect(fightPose(p, 8, LENGTHS, { time: 289 }).clip).toBe('stun');
  });

  it('plays move at a dash’s pace for both units of a swap, cutting in, and faces the way each goes', () => {
    const { p, fx } = controlFight();
    stepTo(p, fx, 225);
    // Team B's Sam (7) casts Loyal on 200, releasing on 212, when he and Merry (9) swap, arriving on 222.
    expect(displaces(p).filter((e) => e.tick === 212).map((e) => [e.unit, e.kind, e.arriveTick])).toEqual([
      [7, 'swap', 222],
      [9, 'swap', 222],
    ]);
    expect(fightPose(p, 7, LENGTHS, { time: 205 }).clip).toBe('cast');
    for (const unit of [7, 9]) {
      expect(fightPose(p, unit, LENGTHS, { time: 212 })).toMatchObject({ clip: 'move', from: null, weight: 1, time: 0 });
      expect(fightPose(p, unit, LENGTHS, { time: 216 }).time).toBeCloseTo((2 * 4) / T, 9);
    }
    p.time = 217;
    expect(fightFacing(p, 9, p.combat.state.units[9]!.target)).toBeCloseTo(facing(at(0, 4), at(1, 5))!, 9);
    expect(fightFacing(p, 7, p.combat.state.units[7]!.target)).toBeCloseTo(facing(at(1, 5), at(0, 4))!, 9);
  });
});

describe('displacement effects', () => {
  it('kicks dust up behind a knocked-back unit until just after it arrives, and skips its hit’s push', () => {
    const { p, fx } = controlFight();
    stepTo(p, fx, 237);
    const dust = fx.knockDust.find((d) => d.unit === 5)!;
    expect(dust).toMatchObject({ start: 237, arrive: 242 });
    expect(dust.end).toBeCloseTo(242 + EFFECTS.knockback.fade * T, 9);
    // The charge's blow on him on 237 squashes him but doesn't push him: the knockback already moves him.
    const hit = fx.hits.find((h) => h.target === 5 && h.start === 237)!;
    expect(hit).toMatchObject({ source: 10, push: false });
    p.time = 238;
    const state = fx.hitInto({ x: 0, z: 0, squash: 0, ripple: 0 }, 5);
    expect([state.x, state.z]).toEqual([0, 0]);
    expect(state.squash).toBeGreaterThan(0);
    stepTo(p, fx, 255);
    expect(fx.knockDust).not.toContain(dust);
  });

  it('trails a faint ribbon in the ability’s colour after each unit of a swap', () => {
    const { p, fx } = controlFight();
    stepTo(p, fx, 212);
    const ribbons = fx.ribbons.filter((r) => r.swap);
    expect(ribbons.map((r) => [r.unit, r.start, r.arrive, r.colour])).toEqual([
      [7, 212, 222, ABILITY_LOOKS.sam!.colour],
      [9, 212, 222, ABILITY_LOOKS.sam!.colour],
    ]);
  });

  it('flies a thrown unit in the lob’s arc in place of the boulder, tumbling, and hides the thrower’s boulder', () => {
    const { p, fx } = controlFight();
    stepTo(p, fx, 266);
    // Before the release the boulder is on its way to fly.
    const boulder = fx.missiles.find((m) => m.from === 1 && m.lob)!;
    expect(boulder).toMatchObject({ start: 267, end: 290, kind: 'stone' });
    // Háma can be lifted as Treebeard casts on 252, so no boulder is in his hand through the wind-up.
    expect(fx.boulderHidden(1, 251.5)).toBe(false);
    expect(fx.boulderHidden(1, 252)).toBe(true);
    expect(fx.boulderHidden(1, 266.5)).toBe(true);
    stepTo(p, fx, 267);
    expect(fx.missiles).not.toContain(boulder);
    expect(fx.thrown).toEqual([{ start: 267, end: 290, unit: 8, source: 1, colour: abilityLook('treebeard').colour }]);
    const flying: ThrownState = { lift: 0, tumble: 0, way: 0 };
    expect(fx.thrownInto(flying, 8, 278.5)).toBe(true);
    expect(flying.lift).toBeCloseTo(EFFECTS.lob.arc, 9);
    expect(flying.tumble).toBeCloseTo(Math.PI * EFFECTS.throw.tumble, 9);
    expect(flying.way).toBeCloseTo(facing(at(1, 3), at(1, 2))!, 9);
    expect(fx.thrownInto(flying, 8, 267)).toBe(true);
    expect(flying.lift).toBe(0);
    expect(fx.thrownInto(flying, 8, 290)).toBe(false);
    expect(fx.thrownInto(flying, 1, 278.5)).toBe(false);
    // Treebeard's own boulder is hidden as the unit flies in its place.
    expect(fx.boulderHidden(1, 268)).toBe(true);
    expect(fx.boulderHidden(1, 267 + EFFECTS.throw.hideBoulder * T)).toBe(false);
    // It lands with the lob's blast.
    stepTo(p, fx, 290);
    expect(fx.bursts.some((b) => b.heart && b.start === 290)).toBe(true);
  });

  it('flies the boulder when no unit is thrown, and flares at a Hobbit’s feet as it shrugs off a throw or knockback', () => {
    // The control preset against a random board, seed 5: Merry (8) shrugs off Treebeard's throw on 117, and Sam (10)
    // Sauron's knockback on 205.
    const { p, fx } = fight('control', 'random', 5);
    stepTo(p, fx, 117);
    expect(p.combat.events.filter((e) => e.type === 'shrug')).toEqual([{ type: 'shrug', tick: 117, unit: 8, source: 1, status: 'throw', left: 0 }]);
    expect(displaces(p).filter((e) => e.unit === 8)).toEqual([]);
    expect(fx.thrown).toEqual([]);
    expect(fx.missiles.filter((m) => m.from === 1 && m.lob)).toEqual([expect.objectContaining({ start: 117, end: 140 })]);
    // Merry had a shrug left as the cast started, so Treebeard held the boulder through the wind-up.
    expect(fx.boulderHidden(1, 116)).toBe(false);
    expect(fx.boulderHidden(1, 118)).toBe(false);
    expect(fx.shrugFlares).toEqual([expect.objectContaining({ start: 117, unit: 8, source: 1, feet: true })]);
    stepTo(p, fx, 205);
    expect(p.combat.events.filter((e) => e.type === 'shrug').at(-1)).toEqual({ type: 'shrug', tick: 205, unit: 10, source: 4, status: 'knockback', left: 0 });
    expect(fx.shrugFlares).toEqual([expect.objectContaining({ start: 205, unit: 10, source: 4, feet: true })]);
    expect(displaces(p).filter((e) => e.unit === 10 && e.kind === 'knockback')).toEqual([]);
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
    const { p, fx } = controlFight();
    stepTo(p, fx, 123);
    // The Ringwraith's Black Breath silences Legolas (13) from 123 to 213; he dies on 154.
    expect(p.combat.events).toContainEqual(expect.objectContaining({ type: 'status', tick: 123, target: 13, status: 'silence', expiresTick: 213 }));
    expect(fx.seals).toEqual([{ start: 123, end: 213, unit: 13 }]);
    expect(p.combat.state.units[13]!.statuses.has('silence')).toBe(true);
    stepTo(p, fx, 154);
    expect(fx.seals[0]!.end).toBeCloseTo(154 + EFFECTS.silence.grow * T, 9);
  });

  it('draws a taunt’s line while combat.state gives the unit its taunter, ending as the taunt does', () => {
    const { p, fx } = controlFight();
    stepTo(p, fx, 154);
    expect([8, 10, 11].map((u) => fx.taunterOf(u))).toEqual([null, null, null]);
    stepTo(p, fx, 155);
    // Boromir's Horn of Gondor taunts Háma, Théoden and Aragorn until 215; Sam and Merry shrug it off.
    expect([7, 8, 9, 10, 11].map((u) => fx.taunterOf(u))).toEqual([null, 0, null, 0, 0]);
    stepTo(p, fx, 214);
    expect(fx.taunterOf(10)).toBe(0);
    stepTo(p, fx, 215);
    expect([8, 10, 11].map((u) => fx.taunterOf(u))).toEqual([null, null, null]);
  });

  it('ends a taunt’s line early as its taunter dies', () => {
    // The control preset against a random board, seed 2: Boromir's taunt until 166 ends with him on 117.
    const { p, fx } = fight('control', 'random', 2);
    stepTo(p, fx, 116);
    const taunted = p.combat.state.units.filter((u) => fx.taunterOf(u.id) === 0).map((u) => u.id);
    expect(taunted.length).toBeGreaterThan(0);
    stepTo(p, fx, 117);
    expect(p.combat.state.units[0]!.alive).toBe(false);
    expect(taunted.map((u) => fx.taunterOf(u))).toEqual(taunted.map(() => null));
  });

  it('moves a taunt’s line to a newer taunter, and pulses it only without reduced motion', () => {
    // combat.state as a newer taunt leaves it: unit 2 taunted by 1, then by 0.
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
    // The control preset against the rohirrim preset, seed 5: Grishnákh (5) executes Merry (9) on 159.
    const { p, fx } = fight('control', 'rohirrim', 5);
    stepTo(p, fx, 159);
    expect(p.combat.events.filter((e) => e.type === 'death' && e.tick === 159)).toEqual([{ type: 'death', tick: 159, unit: 9, executedBy: 5 }]);
    expect(fx.slashes).toEqual([expect.objectContaining({ start: 159, unit: 9, executor: 5, colour: ABILITY_LOOKS.grishnakh!.colour })]);
    expect(fx.bursts).toContainEqual(expect.objectContaining({ start: 159, unit: 9, colour: EFFECTS.execute.sparks, count: EFFECTS.execute.count }));
    expect(fx.hitStops).toContainEqual(expect.objectContaining({ start: 159, units: [5, 9] }));
    // No shake: it isn't a big moment.
    expect(fx.shakes.filter((s) => s.start === 159)).toEqual([]);
    expect(fx.poseTime(5, 160)).toBe(159);
    // The chunk of the bar for what it had left holds, then drains, as a hit's does.
    const hold = EFFECTS.drain.hold * T;
    expect(fx.executeDrain(9, 159)).toBe(1);
    expect(fx.executeDrain(9, 159 + hold - 0.5)).toBe(1);
    expect(fx.executeDrain(9, 159 + hold + (EFFECTS.drain.seconds * T) / 2)).toBeCloseTo(0.5, 9);
    expect(fx.executeDrain(9, 159 + hold + EFFECTS.drain.seconds * T)).toBe(-1);
    expect(fx.executeDrain(5, 159)).toBe(-1);
    // Reduced motion keeps the slash and the sparks, and leaves out the hit-stop.
    fx.still = true;
    expect(fx.poseTime(5, 160)).toBe(160);
    expect(fx.slashes.length).toBe(1);
  });

  it('marks a death without executedBy as no execute', () => {
    const { p, fx } = controlFight();
    stepTo(p, fx, 154);
    expect(p.combat.events).toContainEqual({ type: 'death', tick: 154, unit: 13, executedBy: null });
    expect(fx.slashes).toEqual([]);
    expect(fx.executeDrain(13, 154)).toBe(-1);
  });
});

describe('frames between ticks', () => {
  it('keeps the A2 lists from frame to frame between ticks', () => {
    const { p, fx } = controlFight();
    stepTo(p, fx, 270);
    const lists = [fx.knockDust, fx.thrown, fx.slashes, fx.seals, fx.ribbons];
    const lengths = lists.map((l) => l.length);
    p.time = 270.4;
    fx.update();
    [fx.knockDust, fx.thrown, fx.slashes, fx.seals, fx.ribbons].forEach((list, i) => {
      expect(list).toBe(lists[i]);
      expect(list.length).toBe(lengths[i]);
    });
  });
});
