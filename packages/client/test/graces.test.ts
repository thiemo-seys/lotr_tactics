// Roster slice C's Grace and the save in the viewer (docs/viewer-spec.md section 5, Grace and the save): the
// Evenstar's gem from its `status` event until a save, its expiry or the unit's death, kept through a newer Grace,
// and its fall of light (graces.ts); the save's burst, hit-stop and its Grace's heal filling the bar from its sliver
// (graces.ts, label-marks.ts); the burst with no heal at Grip; an execute through Grace; reduced motion; the label's
// icon and the card's line. The fights are real ones from the gaps preset, and each test first pins the events it
// relies on, so a change in the sim fails there.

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

/** The fight without the events `drop` picks, as at Grip, where a Grace's heal does nothing and emits none. */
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

/**
 * The gaps preset against the control preset, seed 10: 0 Glóin, 1 Gimli, 2 Bandobras, 4 Arwen (team A); 9
 * Treebeard, 13 Grishnákh (team B). Arwen graces Glóin on 132, whom Grishnákh executes through it on 159, and
 * Gimli on 286, whom Treebeard's blow on 308 would have killed: the save, and Arwen's heal of 345.
 */
const gapsFight = () => fight('control', 10);

describe('the gem', () => {
  it('hangs at a unit from its Grace’s status event, with a fall of light in Arwen’s colour, and the label’s icon', () => {
    const { p, fx } = gapsFight();
    stepTo(p, fx, 132);
    expect(p.combat.events).toContainEqual(grace(132, 4, 0, 282));
    expect(fx.graces.gems).toEqual([{ start: 132, end: 282, unit: 0, out: GRACE_LOOKS.gem.fade * T }]);
    expect(fx.graces.falls).toEqual([{ start: 132, end: 132 + GRACE_LOOKS.fall.seconds * T, unit: 0, colour: ABILITY_LOOKS.arwen!.colour }]);
    const state: GemState = { grow: 0, glint: 0 };
    const gem = fx.graces.gems[0]!;
    // It grows in over GRACE_LOOKS.gem.grow.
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
    stepTo(p, fx, 159);
    expect(p.combat.events.filter((e) => e.type === 'death' && e.tick === 159)).toEqual([{ type: 'death', tick: 159, unit: 0, executedBy: 13 }]);
    expect(p.combat.events.filter((e) => e.type === 'damage' && e.savedBy !== null)).toEqual([]);
    // The execute's slash, as for any executed unit, and the gem shrinking away with it.
    expect(fx.slashes).toEqual([expect.objectContaining({ start: 159, unit: 0, executor: 13 })]);
    const gem = fx.graces.gems.find((g) => g.unit === 0)!;
    const shrink = GRACE_LOOKS.gem.grow * T;
    expect(gem).toMatchObject({ end: 159 + shrink, out: shrink });
    const state: GemState = { grow: 0, glint: 0 };
    expect(fx.graces.gemInto(state, gem, 159).grow).toBe(1);
    expect(fx.graces.gemInto(state, gem, 159 + shrink).grow).toBe(0);
    expect(fx.graces.saves).toEqual([]);
    stepTo(p, fx, 159 + shrink);
    expect(fx.graces.gems).toEqual([]);
  });

  it('is kept through a newer Grace, to the newer one’s expiry, and fades out as an unspent Grace expires', () => {
    // The gaps preset against the control preset, seed 9: Arwen graces Glóin (0) on 284, again on 374 while that
    // one lasts, and again on 518, with no save between.
    const { p, fx } = fight('control', 9);
    stepTo(p, fx, 380);
    expect(p.combat.events).toContainEqual(grace(284, 4, 0, 434));
    expect(p.combat.events).toContainEqual(grace(374, 4, 0, 524));
    expect(p.combat.events.filter((e) => e.type === 'damage' && e.savedBy !== null && e.tick >= 284)).toEqual([]);
    const gems = fx.graces.gems.filter((g) => g.unit === 0);
    expect(gems).toEqual([{ start: 284, end: 524, unit: 0, out: GRACE_LOOKS.gem.fade * T }]);
    // The newer Grace's fall of light comes as it lands, the gem staying whole.
    expect(fx.graces.falls.filter((f) => f.unit === 0).map((f) => f.start)).toEqual([374]);
    const state: GemState = { grow: 0, glint: 0 };
    expect(fx.graces.gemInto(state, gems[0]!, 380).grow).toBe(1);
    // An unspent Grace fades over GRACE_LOOKS.gem.fade to its expiry, with no burst.
    const fade = GRACE_LOOKS.gem.fade * T;
    expect(fx.graces.gemInto(state, gems[0]!, 524 - fade).grow).toBe(1);
    expect(fx.graces.gemInto(state, gems[0]!, 524 - fade / 2).grow).toBeCloseTo(0.5, 6);
    expect(fx.graces.gemInto(state, gems[0]!, 524).grow).toBe(0);
  });
});

describe('the save', () => {
  it('breaks the gem into a burst of rays with a hit-stop on the unit, and holds the bar at its sliver as the heal fills it', () => {
    const { p, fx } = gapsFight();
    stepTo(p, fx, 308);
    const saved = p.combat.events.filter((e) => e.tick === 308 && e.type !== 'attack' && (e.type === 'damage' || e.type === 'heal') && (e.target === 1 || e.source === 4));
    expect(saved).toEqual([
      { type: 'damage', tick: 308, source: 9, target: 1, amount: 8, absorbed: 0, damageType: 'physical', crit: false, kind: 'attack', savedBy: 4, poison: false },
      { type: 'heal', tick: 308, source: 4, target: 1, amount: 345, gift: null },
    ]);
    const gimli = p.combat.state.units[1]!;
    expect(gimli.health).toBe(346);
    expect(hasStatus(gimli, 'grace')).toBe(false);
    // The gem goes at once, broken, and the burst takes its place.
    expect(fx.graces.gems.filter((g) => g.unit === 1)).toEqual([]);
    expect(fx.graces.saves).toEqual([expect.objectContaining({ start: 308, unit: 1, source: 4, heal: 345 })]);
    const save = fx.graces.saves[0]!;
    expect(fx.graces.burstShare(save, 308)).toBe(0);
    expect(fx.graces.burstShare(save, 308 + (GRACE_LOOKS.save.seconds * T) / 2)).toBeCloseTo(0.5, 9);
    expect(fx.graces.burstShare(save, 308 + GRACE_LOOKS.save.seconds * T)).toBe(-1);
    // A big moment's hit-stop on the unit alone, without the shake.
    expect(fx.hitStops).toContainEqual({ start: 308, end: 308 + 2 * HIT_STOP_TICKS, units: [1] });
    expect(fx.shakes.filter((s) => s.start === 308)).toEqual([]);
    expect(fx.poseTime(1, 309)).toBe(308);
    // The hit shows as any does, its chunk what it took, down to the sliver; the heal is held back, then fills.
    expect(fx.drain(1, 308)).toBe(8);
    const { hold, fill } = GRACE_LOOKS.save;
    expect(fx.graces.healHeld(1, 308)).toBe(345);
    expect(fx.graces.healHeld(1, 308 + hold * T)).toBe(345);
    expect(fx.graces.healHeld(1, 308 + (hold + fill / 2) * T)).toBeCloseTo(172.5, 6);
    expect(fx.graces.healHeld(1, 308 + (hold + fill) * T)).toBe(0);
    expect(fx.graces.healHeld(0, 308)).toBe(0);
    expect(labelMarksInto(noMarks(), fx, 1, 'A').healHeld).toBe(345);
  });

  it('keeps the gem and the burst under reduced motion, without the hit-stop', () => {
    const { p, fx } = gapsFight();
    fx.still = true;
    stepTo(p, fx, 308);
    expect(fx.graces.saves.length).toBe(1);
    expect(fx.graces.burstShare(fx.graces.saves[0]!, 309)).toBeGreaterThan(0);
    expect(fx.poseTime(1, 309)).toBe(309);
  });

  it('bursts with no heal at Grip, where the Grace’s heal emits no event', () => {
    const { p, fx } = fight('control', 10, without((e) => e.type === 'heal' && e.tick === 308 && e.source === 4));
    stepTo(p, fx, 308);
    expect(p.combat.events.filter((e) => e.type === 'heal' && e.tick === 308 && e.source === 4)).toEqual([]);
    expect(fx.graces.saves).toEqual([expect.objectContaining({ start: 308, unit: 1, heal: 0 })]);
    expect(fx.graces.healHeld(1, 308)).toBe(0);
    expect(fx.graces.burstShare(fx.graces.saves[0]!, 308)).toBe(0);
  });
});

describe('the card’s Grace line', () => {
  it('names the Grace’s giver and the heal it holds while it lasts, and drops it once a save spends it', () => {
    const { p, fx } = gapsFight();
    stepTo(p, fx, 300);
    const line = statusLines(p.combat.state.units[1]!, p.combat.events).find((l) => l.icon === 'grace');
    expect(line).toEqual({ icon: 'grace', text: 'Grace from Arwen: survives fatal damage at 1 Health, then heals 345' });
    stepTo(p, fx, 308);
    expect(statusLines(p.combat.state.units[1]!, p.combat.events).filter((l) => l.icon === 'grace')).toEqual([]);
  });
});

describe('the gaps preset', () => {
  it('shows Glóin’s Cleaving blow, Bandobras’s knockback and Alatar’s Blue fire bouncing', () => {
    // Against the control preset, seed 10: Blue fire bounces between 4 enemies on 190 and Bullroarer knocks Boromir
    // (8) back 2 hexes on 252; seed 2: Glóin casts his Cleaving blow on 190 and it lands on 202, 180 true damage.
    const ten = createCombat({ seed: 10, stage: 2, teams: fightBoards('gaps', 'control', 10) });
    while (ten.tick < 260) ten.step();
    const blue = ten.events.find((e) => e.type === 'cast' && e.unit === 6);
    expect(blue?.type === 'cast' && blue.ability === 'Blue fire' && blue.aims[0]!.units.length).toBe(4);
    expect(ten.events.find((e) => e.type === 'displace' && e.source === 2)).toMatchObject({ tick: 252, unit: 8, kind: 'knockback' });
    const two = createCombat({ seed: 2, stage: 2, teams: fightBoards('gaps', 'control', 2) });
    while (two.tick < 205) two.step();
    expect(two.events.find((e) => e.type === 'cast' && e.unit === 0)).toMatchObject({ tick: 190, ability: 'Cleaving blow' });
    expect(two.events.find((e) => e.type === 'damage' && e.source === 0 && e.kind === 'ability')).toMatchObject({ tick: 202, amount: 180, damageType: 'true' });
  });
});
