import { TICKS_PER_SECOND, createCombat, type Combat, type CombatEvent, type CombatInput } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { fightFacing, fightPose, type ClipLengths } from '../src/animation.js';
import { fightBoards, type BoardChoice } from '../src/boards.js';
import { Effects } from '../src/effects.js';
import { labelMarksInto, noMarks } from '../src/label-marks.js';
import { hexToWorld, type Point } from '../src/layout.js';
import { Playback, facing } from '../src/playback.js';
import { TETHER_LOOKS } from '../src/tether-looks.js';
import { SAGE_COLOUR, type FeedState } from '../src/tethers.js';
import { ABILITY_LOOKS } from '../src/unit-looks.js';

const T = TICKS_PER_SECOND;
const LENGTHS: ClipLengths = { idle: 2.4, move: 0.6, attack: 0.9, cast: 0.7, stun: 0.8, death: 0.4, victory: 0.5 };

function fight(b: BoardChoice, seed: number, pits?: CombatInput['pits'], wrap: (combat: Combat) => Combat = (c) => c): { p: Playback; fx: Effects } {
  const p = new Playback(wrap(createCombat({ seed, stage: 2, teams: fightBoards('shadow', b, seed), ...(pits === undefined ? {} : { pits }) })));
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

const shadowFight = () => fight('rohirrim', 68);
const feedingFight = () => fight('items', 1);
const heldPull = () => fight('rohirrim', 24);
const unmovedPull = (wrap?: (combat: Combat) => Combat) => fight('rohirrim', 5, { A: 4, B: 0 }, wrap);

describe('the pull', () => {
  it('carries the pulled unit in a straight line along the ground from its release to its arrival', () => {
    const { p, fx } = shadowFight();
    stepTo(p, fx, 205);
    expect(p.combat.events).toContainEqual({ type: 'displace', tick: 205, unit: 13, source: 1, kind: 'pull', path: [{ q: 4, r: 4 }, { q: 3, r: 3 }], departTick: 205, arriveTick: 215 });
    const from = p.position(13, 205);
    const to = at(3, 3);
    const half = p.position(13, 210);
    expect(half.x).toBeCloseTo((from.x + to.x) / 2, 6);
    expect(half.z).toBeCloseTo((from.z + to.z) / 2, 6);
    expect(p.position(13, 215).x).toBeCloseTo(to.x, 6);
  });

  it('plays stun while pulled, and keeps the way the unit faced as it was seized', () => {
    const { p, fx } = shadowFight();
    stepTo(p, fx, 220);
    expect(fightPose(p, 13, LENGTHS, { time: 208 }).clip).toBe('stun');
    expect(fightPose(p, 13, LENGTHS, { time: 214 }).clip).toBe('stun');
    p.time = 204;
    const before = fightFacing(p, 13, p.combat.state.units[13]!.target);
    const dragged = facing(p.position(13, 205), at(3, 3))!;
    for (const time of [206, 210, 214]) {
      p.time = time;
      const now = fightFacing(p, 13, p.combat.state.units[13]!.target);
      expect(now).toBeCloseTo(before!, 6);
      expect(now).not.toBeCloseTo(dragged, 3);
    }
  });

  it('draws an aim line to the unit through the wind-up, and a chain from the release to its arrival', () => {
    const { p, fx } = shadowFight();
    stepTo(p, fx, 195);
    const aim = fx.aimLines.find((l) => l.source === 1 && l.target === 13);
    expect(aim).toMatchObject({ start: 190, end: 205, release: 205, colour: ABILITY_LOOKS['olog-hai']!.colour });
    stepTo(p, fx, 205);
    const chain = fx.tethers.pulls.find((l) => l.source === 1 && l.target === 13);
    expect(chain).toMatchObject({ start: 205, end: 215, snap: false, colour: ABILITY_LOOKS['olog-hai']!.colour });
    expect(fx.tethers.pullReach(chain!, 210)).toBe(1);
    expect(fx.knockDust.find((d) => d.unit === 13)).toMatchObject({ start: 205, arrive: 215 });
    stepTo(p, fx, 216);
    expect(fx.tethers.pulls.find((l) => l.target === 13)).toBeUndefined();
  });

  it('holds the chain until the pulled unit arrives, then drops it', () => {
    const { p, fx } = heldPull();
    stepTo(p, fx, 490);
    expect(fx.tethers.pulls.find((l) => l.target === 15)).toMatchObject({ start: 484, end: 494 });
    stepTo(p, fx, 494);
    expect(p.combat.events).toContainEqual({ type: 'death', tick: 494, unit: 15, executedBy: null });
    expect(fx.tethers.pulls.find((l) => l.target === 15)).toBeUndefined();
  });

  it('reaches the unit and snaps back when the release moves nothing', () => {
    const { p, fx } = unmovedPull();
    stepTo(p, fx, 248);
    expect(p.combat.events.filter((e) => e.type === 'displace' && e.kind === 'pull')).toEqual([]);
    expect(p.combat.events).toContainEqual({ type: 'damage', tick: 248, source: 1, target: 13, amount: 308, absorbed: 0, damageType: 'physical', crit: false, kind: 'ability', savedBy: null, poison: false });
    const chain = fx.tethers.pulls.find((l) => l.source === 1 && l.target === 13)!;
    const { reach, snap } = TETHER_LOOKS.pull;
    expect(chain).toMatchObject({ start: 248, snap: true });
    expect(chain.end).toBeCloseTo(248 + (reach + snap) * T, 9);
    expect(fx.tethers.pullReach(chain, 248)).toBe(0);
    expect(fx.tethers.pullReach(chain, 248 + reach * T)).toBeCloseTo(1, 9);
    expect(fx.tethers.pullReach(chain, 248 + (reach + snap) * T)).toBeCloseTo(0, 9);
    expect(fx.knockDust.find((d) => d.unit === 13)).toBeUndefined();
    expect(fightPose(p, 13, LENGTHS, { time: 251 }).clip).not.toBe('stun');
  });

  it('flares at a Hobbit’s feet as it shrugs off a pull, and the chain snaps back', () => {
    const shrug: CombatEvent = { type: 'shrug', tick: 248, unit: 13, source: 1, status: 'pull', left: 0 };
    const { p, fx } = unmovedPull(withEvents([shrug]));
    stepTo(p, fx, 249);
    expect(fx.shrugFlares).toContainEqual(expect.objectContaining({ unit: 13, source: 1, feet: true }));
    expect(fx.tethers.pulls.find((l) => l.target === 13)?.snap).toBe(true);
  });

  it('makes no chain for a cast interrupted in its wind-up', () => {
    const interrupt: CombatEvent = { type: 'interrupt', tick: 195, unit: 1, source: 9, castTick: 190 };
    const { p, fx } = fight('rohirrim', 68, undefined, (c) => {
      const wrapped = withEvents([interrupt])(c);
      const step = wrapped.step.bind(wrapped);
      return Object.assign(wrapped, {
        step: () => {
          const stepped = step();
          const events = wrapped.events as CombatEvent[];
          const i = events.findIndex((e) => e.type === 'displace' && e.kind === 'pull' && e.tick === 205);
          if (i >= 0) events.splice(i, 1);
          return stepped;
        },
      });
    });
    stepTo(p, fx, 210);
    expect(fx.tethers.pulls.find((l) => l.target === 13)).toBeUndefined();
  });
});

describe('the mana drain', () => {
  it('shows the mana lost as a chunk that holds, then drains, and flies a wisp to the caster', () => {
    const { p, fx } = shadowFight();
    stepTo(p, fx, 167);
    expect(p.combat.events).toContainEqual({ type: 'drain', tick: 167, source: 4, target: 9, amount: 40 });
    const { hold, seconds, wisp } = TETHER_LOOKS.drain;
    expect(fx.tethers.manaLost(9, 167)).toBe(40);
    expect(fx.tethers.manaLost(9, 167 + hold * T)).toBe(40);
    expect(fx.tethers.manaLost(9, 167 + (hold + seconds / 2) * T)).toBeCloseTo(20, 6);
    expect(fx.tethers.manaLost(4, 167)).toBe(0);
    const w = fx.tethers.wisps[0]!;
    expect(w).toMatchObject({ from: 9, to: 4, colour: ABILITY_LOOKS.grima!.colour, start: 167 });
    expect(fx.tethers.wispShare(w, 167 + (wisp / 2) * T)).toBeCloseTo(0.5, 6);
    fx.still = true;
    fx.update();
    expect(fx.tethers.wispShare(w, 167 + (wisp / 2) * T)).toBe(-1);
    expect(fx.tethers.manaLost(9, 167)).toBe(40);
  });

  it('gives the label its chunk among its marks', () => {
    const { p, fx } = shadowFight();
    stepTo(p, fx, 167);
    const marks = labelMarksInto(noMarks(), fx, 9, 'A');
    expect(marks.manaLost).toBe(40);
    expect(labelMarksInto(noMarks(), fx, 12, 'A').manaLost).toBe(0);
  });
});

describe('Despair', () => {
  it('hangs its circlet over the unit while it lasts, gone as it dies', () => {
    const { p, fx } = shadowFight();
    stepTo(p, fx, 170);
    expect(p.combat.events).toContainEqual({ type: 'status', tick: 167, source: 5, target: 9, status: 'despair', stat: null, value: 25, expiresTick: 287, trait: null });
    expect(fx.tethers.despairs).toEqual([{ start: 167, end: 287, unit: 9 }]);
    expect(p.combat.state.units[9]!.statuses.despairPct()).toBe(25);
    const state = { grow: 0, bob: 0 };
    expect(fx.tethers.despairInto(state, fx.tethers.despairs[0]!, 190).grow).toBeCloseTo(1, 6);
    stepTo(p, fx, 200);
    expect(fx.tethers.despairs[0]!.end).toBeCloseTo(199 + TETHER_LOOKS.despair.grow * T, 9);
    stepTo(p, fx, 214);
    expect(fx.tethers.despairs).toEqual([]);
  });

  it('bobs the circlet, but not under reduced motion', () => {
    const { p, fx } = shadowFight();
    stepTo(p, fx, 180);
    const state = { grow: 0, bob: 0 };
    const mark = fx.tethers.despairs[0]!;
    const bobs = [172, 175, 178].map((t) => fx.tethers.despairInto(state, mark, t).bob);
    expect(new Set(bobs.map((b) => b.toFixed(3))).size).toBeGreaterThan(1);
    fx.still = true;
    fx.update();
    expect(fx.tethers.despairInto(state, mark, 175).bob).toBe(0);
  });
});

describe('feeding the carry', () => {
  it('runs a thread from each Sage to the fed unit, fainter and without a burst for a feed of nothing', () => {
    const { p, fx } = feedingFight();
    stepTo(p, fx, 205);
    expect(p.combat.events.filter((e) => e.type === 'feed')).toEqual([
      { type: 'feed', tick: 167, unit: 4, target: 8, amount: 10 },
      { type: 'feed', tick: 167, unit: 5, target: 8, amount: 10 },
      { type: 'feed', tick: 205, unit: 7, target: 8, amount: 0 },
    ]);
    const { seconds } = TETHER_LOOKS.feed;
    const state: FeedState = { head: 0, strength: 0, burst: 0 };
    const empty = fx.tethers.feeds.find((f) => f.unit === 7)!;
    fx.tethers.feedInto(state, empty, 205 + (seconds / 2) * T);
    expect(state.head).toBeCloseTo(0.5, 6);
    expect(state.strength).toBeCloseTo(TETHER_LOOKS.feed.faint, 6);
    fx.tethers.feedInto(state, empty, 205 + seconds * T + 1);
    expect(state.burst).toBe(-1);
    expect(fx.tethers.fedInto({ amount: 0, strength: 0 }, 8, 205 + seconds * T + 1).strength).toBe(0);
    const { p: q, fx: gx } = feedingFight();
    stepTo(q, gx, 167);
    const fed = gx.tethers.feeds[0]!;
    gx.tethers.feedInto(state, fed, 167 + (seconds / 2) * T);
    expect(state.strength).toBe(1);
    gx.tethers.feedInto(state, fed, 167 + seconds * T + 1);
    expect(state.burst).toBeGreaterThanOrEqual(0);
    expect(SAGE_COLOUR).toBe(0xe0b48c);
  });

  it('makes the gained mana glow on the fed unit’s bar as the thread arrives, and not for a feed of nothing', () => {
    const { p, fx } = feedingFight();
    stepTo(p, fx, 180);
    const { seconds, glow } = TETHER_LOOKS.feed;
    const glowAt = (time: number) => fx.tethers.fedInto({ amount: 0, strength: 0 }, 8, time);
    expect(glowAt(168).strength).toBe(0);
    expect(glowAt(167 + seconds * T)).toEqual({ amount: 10, strength: 1 });
    expect(glowAt(167 + (seconds + glow / 2) * T).strength).toBeCloseTo(0.5, 6);
    p.time = 167 + seconds * T + 1;
    const marks = labelMarksInto(noMarks(), fx, 8, 'A');
    expect(marks.fed).toBe(10);
    expect(marks.fedGlow).toBeGreaterThan(0);
  });
});

describe('Shagrat’s stacks', () => {
  it('draw nothing on the board', () => {
    const { p, fx } = shadowFight();
    stepTo(p, fx, 170);
    expect(p.combat.events).toContainEqual({ type: 'status', tick: 164, source: 0, target: 0, status: 'buff', stat: 'armor', value: 20, expiresTick: null, trait: null });
    expect(fx.statusRings.filter((r) => r.unit === 0 && r.start === 164)).toEqual([]);
  });
});

describe('frames between ticks', () => {
  it('keeps the tethers’ lists from frame to frame between ticks', () => {
    const { p, fx } = shadowFight();
    stepTo(p, fx, 207);
    const t = fx.tethers;
    const lists = [t.pulls, t.wisps, t.chunks, t.despairs, t.feeds];
    const lengths = lists.map((l) => l.length);
    p.time = 207.4;
    fx.update();
    [t.pulls, t.wisps, t.chunks, t.despairs, t.feeds].forEach((list, i) => {
      expect(list).toBe(lists[i]);
      expect(list.length).toBe(lengths[i]);
    });
  });
});
