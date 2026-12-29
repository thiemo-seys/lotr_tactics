import { TICKS_PER_SECOND, createCombat, type Combat, type CombatEvent } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { fightBoards, type BoardChoice } from '../src/boards.js';
import { HIT_STOP_TICKS, Effects } from '../src/effects.js';
import { GRACE_LOOKS } from '../src/grace-looks.js';
import type { GemState } from '../src/graces.js';
import { labelMarksInto, noMarks } from '../src/label-marks.js';
import { Playback } from '../src/playback.js';
import { statusLines } from '../src/status-lines.js';
import { ABILITY_LOOKS } from '../src/unit-looks.js';
import { STATUSES, hasStatus } from '../src/ui/labels.js';

const T = TICKS_PER_SECOND;

function fight(b: BoardChoice, seed: number, wrap: (combat: Combat) => Combat = (c) => c): { p: Playback; fx: Effects } {
  const p = new Playback(wrap(createCombat({ seed, stage: 2, teams: fightBoards('gaps', b, seed) })));
  p.playing = false;
  return { p, fx: new Effects(p) };
}

function stepTo(p: Playback, fx: Effects, tick: number): void {
  while (p.combat.tick < tick && !p.combat.isOver()) p.step();
  p.time = Math.max(p.time, tick);
  fx.update();
}

function without(drop: (e: CombatEvent) => boolean): (fight: Combat) => Combat {
  return (fight) => {
    const events: CombatEvent[] = [];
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
  };
}

const grace = (tick: number, source: number, target: number, expiresTick: number, value = 345): CombatEvent => ({
  type: 'status',
  tick,
  source,
  target,
  status: 'grace',
  stat: null,
  value,
  expiresTick,
  trait: null,
});

const gapsFight = () => fight('control', 2077);

describe('the gem', () => {
  it('hangs at a unit from its Grace’s status event, with a fall of light in Arwen’s colour, and the label’s icon', () => {
    const { p, fx } = gapsFight();
    stepTo(p, fx, 132);
    expect(p.combat.events).toContainEqual(grace(132, 4, 0, 282));
    expect(fx.graces.gems).toEqual([{ start: 132, end: 282, unit: 0, out: GRACE_LOOKS.gem.fade * T }]);
    expect(fx.graces.falls).toEqual([{ start: 132, end: 132 + GRACE_LOOKS.fall.seconds * T, unit: 0, colour: ABILITY_LOOKS.arwen!.colour }]);
    const state: GemState = { grow: 0, glint: 0 };
    const gem = fx.graces.gems[0]!;
    expect(fx.graces.gemInto(state, gem, 132).grow).toBe(0);
    expect(fx.graces.gemInto(state, gem, 132 + GRACE_LOOKS.gem.grow * T).grow).toBe(1);
    expect(fx.graces.fallShare(fx.graces.falls[0]!, 132)).toBe(0);
    expect(STATUSES.filter((s) => hasStatus(p.combat.state.units[0]!, s))).toContain('grace');
  });

  it('glints slowly, and holds still under reduced motion, with no fall of light', () => {
    const { p, fx } = gapsFight();
    stepTo(p, fx, 140);
    const gem = fx.graces.gems[0]!;
    const state: GemState = { grow: 0, glint: 0 };
    const glints = [140, 150, 160, 170].map((t) => fx.graces.gemInto(state, gem, t).glint);
    expect(new Set(glints).size).toBeGreaterThan(1);
    for (const g of glints) expect(g).toBeGreaterThanOrEqual(GRACE_LOOKS.gem.glint[0]);
    fx.still = true;
    fx.update();
    expect([140, 150, 160, 170].map((t) => fx.graces.gemInto(state, gem, t).glint)).toEqual(Array(4).fill(GRACE_LOOKS.gem.glint[0]));
    expect(fx.graces.gemInto(state, gem, 150).grow).toBe(1);
    p.time = 133;
    expect(fx.graces.fallShare(fx.graces.falls[0]!, 133)).toBe(-1);
  });

  it('goes with a unit executed through its Grace, which the execute leaves unspent', () => {
    const { p, fx } = gapsFight();
    stepTo(p, fx, 174);
    expect(p.combat.events.filter((e) => e.type === 'death' && e.tick === 174)).toEqual([{ type: 'death', tick: 174, unit: 0, executedBy: 13 }]);
    expect(p.combat.events.filter((e) => e.type === 'damage' && e.savedBy !== null)).toEqual([]);
    expect(fx.slashes).toEqual([expect.objectContaining({ start: 174, unit: 0, executor: 13 })]);
    const gem = fx.graces.gems.find((g) => g.unit === 0)!;
    const shrink = GRACE_LOOKS.gem.grow * T;
    expect(gem).toMatchObject({ end: 174 + shrink, out: shrink });
    const state: GemState = { grow: 0, glint: 0 };
    expect(fx.graces.gemInto(state, gem, 174).grow).toBe(1);
    expect(fx.graces.gemInto(state, gem, 174 + shrink).grow).toBe(0);
    expect(fx.graces.saves).toEqual([]);
    stepTo(p, fx, 174 + shrink);
    expect(fx.graces.gems).toEqual([]);
  });

  it('is kept through a newer Grace, to the newer one’s expiry, and fades out as an unspent Grace expires', () => {
    const { p, fx } = fight('control', 9);
    stepTo(p, fx, 416);
    expect(p.combat.events).toContainEqual(grace(290, 4, 2, 440));
    expect(p.combat.events).toContainEqual(grace(410, 4, 2, 560));
    expect(p.combat.events.filter((e) => e.type === 'damage' && e.savedBy !== null && e.tick >= 290)).toEqual([]);
    const gems = fx.graces.gems.filter((g) => g.unit === 2);
    expect(gems).toEqual([{ start: 290, end: 560, unit: 2, out: GRACE_LOOKS.gem.fade * T }]);
    expect(fx.graces.falls.filter((f) => f.unit === 2).map((f) => f.start)).toEqual([410]);
    const state: GemState = { grow: 0, glint: 0 };
    expect(fx.graces.gemInto(state, gems[0]!, 416).grow).toBe(1);
    const fade = GRACE_LOOKS.gem.fade * T;
    expect(fx.graces.gemInto(state, gems[0]!, 560 - fade).grow).toBe(1);
    expect(fx.graces.gemInto(state, gems[0]!, 560 - fade / 2).grow).toBeCloseTo(0.5, 6);
    expect(fx.graces.gemInto(state, gems[0]!, 560).grow).toBe(0);
  });
});

describe('the save', () => {
  it('breaks the gem into a burst of rays with a hit-stop on the unit, and holds the bar at its sliver as the heal fills it', () => {
    const { p, fx } = gapsFight();
    stepTo(p, fx, 403);
    const saved = p.combat.events.filter((e) => e.tick === 403 && e.type !== 'attack' && (e.type === 'damage' || e.type === 'heal') && (e.target === 5 || e.source === 4));
    expect(saved).toEqual([
      { type: 'damage', tick: 403, source: 8, target: 5, amount: 49, absorbed: 0, damageType: 'physical', crit: false, kind: 'attack', savedBy: 4, poison: false },
      { type: 'heal', tick: 403, source: 4, target: 5, amount: 345, gift: null },
    ]);
    const gamling = p.combat.state.units[5]!;
    expect(gamling.health).toBe(346);
    expect(hasStatus(gamling, 'grace')).toBe(false);
    expect(fx.graces.gems.filter((g) => g.unit === 5)).toEqual([]);
    expect(fx.graces.saves).toEqual([expect.objectContaining({ start: 403, unit: 5, source: 4, heal: 345 })]);
    const save = fx.graces.saves[0]!;
    expect(fx.graces.burstShare(save, 403)).toBe(0);
    expect(fx.graces.burstShare(save, 403 + (GRACE_LOOKS.save.seconds * T) / 2)).toBeCloseTo(0.5, 9);
    expect(fx.graces.burstShare(save, 403 + GRACE_LOOKS.save.seconds * T)).toBe(-1);
    expect(fx.hitStops).toContainEqual({ start: 403, end: 403 + 2 * HIT_STOP_TICKS, units: [5] });
    expect(fx.shakes.filter((s) => s.start === 403)).toEqual([]);
    expect(fx.poseTime(5, 404)).toBe(403);
    expect(fx.drain(5, 403)).toBe(49);
    const { hold, fill } = GRACE_LOOKS.save;
    expect(fx.graces.healHeld(5, 403)).toBe(345);
    expect(fx.graces.healHeld(5, 403 + hold * T)).toBe(345);
    expect(fx.graces.healHeld(5, 403 + (hold + fill / 2) * T)).toBeCloseTo(172.5, 6);
    expect(fx.graces.healHeld(5, 403 + (hold + fill) * T)).toBe(0);
    expect(fx.graces.healHeld(0, 403)).toBe(0);
    expect(labelMarksInto(noMarks(), fx, 5, 'A').healHeld).toBe(345);
  });

  it('keeps the gem and the burst under reduced motion, without the hit-stop', () => {
    const { p, fx } = gapsFight();
    fx.still = true;
    stepTo(p, fx, 403);
    expect(fx.graces.saves.length).toBe(1);
    expect(fx.graces.burstShare(fx.graces.saves[0]!, 404)).toBeGreaterThan(0);
    expect(fx.poseTime(5, 404)).toBe(404);
  });

  it('bursts with no heal at Grip, where the Grace’s heal emits no event', () => {
    const { p, fx } = fight('control', 2077, without((e) => e.type === 'heal' && e.tick === 403 && e.source === 4));
    stepTo(p, fx, 403);
    expect(p.combat.events.filter((e) => e.type === 'heal' && e.tick === 403 && e.source === 4)).toEqual([]);
    expect(fx.graces.saves).toEqual([expect.objectContaining({ start: 403, unit: 5, heal: 0 })]);
    expect(fx.graces.healHeld(5, 403)).toBe(0);
    expect(fx.graces.burstShare(fx.graces.saves[0]!, 403)).toBe(0);
  });
});

describe('the card’s Grace line', () => {
  it('names the Grace’s giver and the heal it holds while it lasts, and drops it once a save spends it', () => {
    const { p, fx } = gapsFight();
    stepTo(p, fx, 400);
    const line = statusLines(p.combat.state.units[5]!, p.combat.events).find((l) => l.icon === 'grace');
    expect(line).toEqual({ icon: 'grace', text: 'Grace from Arwen: survives fatal damage at 1 Health, then heals 345' });
    stepTo(p, fx, 403);
    expect(statusLines(p.combat.state.units[5]!, p.combat.events).filter((l) => l.icon === 'grace')).toEqual([]);
  });
});

describe('the gaps preset', () => {
  it('shows Glóin’s Cleaving blow, Bandobras’s knockback and Alatar’s Blue fire bouncing', () => {
    const bounce = createCombat({ seed: 2077, stage: 2, teams: fightBoards('gaps', 'control', 2077) });
    while (bounce.tick < 260) bounce.step();
    const blue = bounce.events.find((e) => e.type === 'cast' && e.unit === 6);
    expect(blue?.type === 'cast' && blue.ability === 'Blue fire' && blue.aims[0]!.units.length).toBe(4);
    expect(bounce.events.find((e) => e.type === 'displace' && e.source === 2)).toMatchObject({ tick: 230, unit: 8, kind: 'knockback' });
    const two = createCombat({ seed: 2, stage: 2, teams: fightBoards('gaps', 'control', 2) });
    while (two.tick < 205) two.step();
    expect(two.events.find((e) => e.type === 'cast' && e.unit === 0)).toMatchObject({ tick: 190, ability: 'Cleaving blow' });
    expect(two.events.find((e) => e.type === 'damage' && e.source === 0 && e.kind === 'ability')).toMatchObject({ tick: 202, amount: 180, damageType: 'true' });
  });
});
