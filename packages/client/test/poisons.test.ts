// Roster slice D's poison and Wounded in the viewer (docs/viewer-spec.md section 5, Poison and Wounded): the drops
// of venom from a poison's `status` event until its last poison's expiry or the unit's death, one fall for several
// poisons, and the still bead under reduced motion (poisons.ts); a poison's damage number with its drop and the
// chunk, with no push, squash or sparks (playback.ts, effects.ts); the Wounded icon on the label and the card's
// poisoned and Wounded lines; and the lair preset's moments. The fights are real ones, and each test first pins the
// events it relies on, so a change in the sim fails there.

import { TICKS_PER_SECOND, createCombat, type CombatEvent } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { PRESETS, fightBoards, type BoardChoice } from '../src/boards.js';
import { Effects, type HitState } from '../src/effects.js';
import { Playback } from '../src/playback.js';
import { POISON_LOOKS } from '../src/poison-looks.js';
import { DROP_GAP, Poisons, type DropState } from '../src/poisons.js';
import { statusLines } from '../src/status-lines.js';
import { STATUSES, hasStatus } from '../src/ui/labels.js';

const T = TICKS_PER_SECOND;
const SHRINK = POISON_LOOKS.shrink * T;
const LIFE = (POISON_LOOKS.drop.gather + POISON_LOOKS.drop.fall + POISON_LOOKS.ring.seconds) * T;

function fight(b: BoardChoice, seed: number): { p: Playback; fx: Effects } {
  const p = new Playback(createCombat({ seed, stage: 2, teams: fightBoards('lair', b, seed) }));
  p.playing = false;
  return { p, fx: new Effects(p) };
}

function stepTo(p: Playback, fx: Effects, tick: number): void {
  while (p.combat.tick < tick && !p.combat.isOver()) p.step();
  p.time = Math.max(p.time, tick);
  fx.update();
}

const status = (tick: number, source: number, target: number, kind: 'poison' | 'wounded', value: number, expiresTick: number): CombatEvent => ({
  type: 'status',
  tick,
  source,
  target,
  status: kind,
  stat: null,
  value,
  expiresTick,
  trait: null,
});

/**
 * The lair preset against the full preset, seed 53: Shelob (1) stings Aragorn (10) on 275, stunning him to 320 and
 * poisoning him to 395 for 160 true damage a second, which ticks on 305, 335, 365 and 395, though she dies on 308;
 * Wounded, his Andúril heals him 120 on 391, and Dáin (8), who isn't, 240.
 */
const aragornFight = () => fight('full', 53);

/**
 * The lair preset against the gaps preset, seed 40: Shelob (1) leaps and stings Gandalf (14) on 213 and dies on
 * 241; her poison's tick on 273 would kill him, but Arwen's (11) Grace saves him and heals him 173, cut by Wounded
 * from 345; the next, on 303, kills him.
 */
const gandalfFight = () => fight('gaps', 40);

describe('the drops of venom', () => {
  it('fall from a poisoned unit from its poison’s status event until the poison expires', () => {
    const { p, fx } = aragornFight();
    stepTo(p, fx, 275);
    expect(p.combat.events).toContainEqual(status(275, 1, 10, 'poison', 160, 395));
    expect(p.combat.events).toContainEqual(status(275, 1, 10, 'wounded', 50, 395));
    expect(p.combat.events).toContainEqual(expect.objectContaining({ type: 'status', tick: 275, target: 10, status: 'stun', expiresTick: 320 }));
    expect(fx.poisons.drips).toEqual([{ start: 275, end: 395 + LIFE, unit: 10, until: 395, died: Infinity }]);
    const drip = fx.poisons.drips[0]!;
    const drop: DropState = { fall: 0, size: 0, ring: -1 };
    // The first gathers at the chest as the poison lands, then falls, and leaves its ring.
    expect(fx.poisons.dropInto(drop, drip, 0, 275)).toBe(true);
    expect(drop).toEqual({ fall: 0, size: 0, ring: -1 });
    expect(fx.poisons.dropInto(drop, drip, 0, 275 + POISON_LOOKS.drop.gather * T)).toBe(true);
    expect(drop).toEqual({ fall: 0, size: 1, ring: -1 });
    fx.poisons.dropInto(drop, drip, 0, 275 + (POISON_LOOKS.drop.gather + POISON_LOOKS.drop.fall / 2) * T);
    expect(drop.fall).toBeGreaterThan(0);
    expect(drop.fall).toBeLessThan(0.5);
    fx.poisons.dropInto(drop, drip, 0, 275 + (POISON_LOOKS.drop.gather + POISON_LOOKS.drop.fall) * T);
    expect(drop).toEqual({ fall: 1, size: 0, ring: 0 });
    expect(fx.poisons.dropInto(drop, drip, 0, 275 + LIFE)).toBe(false);
    // About three a second.
    expect(DROP_GAP).toBe(T / POISON_LOOKS.drop.rate);
    expect(fx.poisons.lastDrop(drip, 300)).toBe(Math.floor(25 / DROP_GAP));
    // None gathers once the poison has expired; the last ones finish falling.
    expect(fx.poisons.lastDrop(drip, 420)).toBe(Math.floor((395 - 275 - 1e-9) / DROP_GAP));
    expect(fx.poisons.dropInto(drop, drip, Math.ceil(120 / DROP_GAP), 400)).toBe(false);
    expect(fx.poisons.poisoned(10, 394)).toBe(true);
    expect(fx.poisons.poisoned(10, 395)).toBe(false);
    expect(fx.poisons.poisoned(1, 300)).toBe(false);
    stepTo(p, fx, 395 + LIFE);
    expect(fx.poisons.drips).toEqual([]);
  });

  it('stop at the unit’s death, shrinking away', () => {
    const { p, fx } = gandalfFight();
    stepTo(p, fx, 303);
    expect(p.combat.events).toContainEqual(status(213, 1, 14, 'poison', 160, 333));
    expect(p.combat.events.filter((e) => e.type === 'death' && (e.unit === 14 || e.unit === 1))).toEqual([
      { type: 'death', tick: 241, unit: 1, executedBy: null },
      { type: 'death', tick: 303, unit: 14, executedBy: null },
    ]);
    const drip = fx.poisons.drips.find((d) => d.unit === 14)!;
    expect(drip).toMatchObject({ start: 213, until: 333, died: 303, end: 303 + SHRINK });
    const drop: DropState = { fall: 0, size: 0, ring: -1 };
    const k = fx.poisons.lastDrop(drip, 303);
    expect(k).toBe(Math.floor((303 - 213 - 1e-9) / DROP_GAP));
    expect(fx.poisons.dropInto(drop, drip, k + 1, 305)).toBe(false);
    // What is falling shrinks away over POISON_LOOKS.shrink.
    const at = (time: number) => (fx.poisons.dropInto(drop, drip, k, time) ? drop.size : -1);
    expect(at(303 + SHRINK / 2)).toBeLessThan(at(303));
    expect(at(303)).toBe(1);
    expect(fx.poisons.dropInto(drop, drip, k, 303 + SHRINK)).toBe(false);
    expect(fx.poisons.poisoned(14, 303)).toBe(false);
  });

  it('draw one fall for several poisons on a unit, to the latest one’s expiry', () => {
    const events: CombatEvent[] = [status(10, 1, 5, 'poison', 160, 130), status(70, 2, 5, 'poison', 160, 190), status(200, 1, 5, 'poison', 160, 320)];
    const playback = { combat: { events }, time: 0 } as unknown as Playback;
    const poisons = new Poisons(playback);
    poisons.update(false);
    // The third comes after the first two have expired, so it starts a fall of its own.
    expect(poisons.drips).toEqual([
      { start: 10, end: 190 + LIFE, unit: 5, until: 190, died: Infinity },
      { start: 200, end: 320 + LIFE, unit: 5, until: 320, died: Infinity },
    ]);
  });

  it('are a still bead at the chest under reduced motion', () => {
    const { p, fx } = aragornFight();
    fx.still = true;
    stepTo(p, fx, 300);
    expect(fx.poisons.still).toBe(true);
    const drip = fx.poisons.drips[0]!;
    expect(fx.poisons.beadSize(drip, 275)).toBe(0);
    expect(fx.poisons.beadSize(drip, 275 + POISON_LOOKS.bead.grow * T)).toBe(1);
    expect(fx.poisons.beadSize(drip, 390)).toBe(1);
    expect(fx.poisons.beadSize(drip, 395 + SHRINK)).toBe(0);
  });
});

describe('a poison’s damage', () => {
  it('shows its number with a drop and its chunk, with no push, squash or sparks', () => {
    const { p, fx } = aragornFight();
    stepTo(p, fx, 305);
    const tick = { type: 'damage', tick: 305, source: 1, target: 10, amount: 160, absorbed: 0, damageType: 'true', crit: false, kind: 'ability', savedBy: null, poison: true };
    expect(p.combat.events).toContainEqual(tick);
    expect(p.texts.filter((t) => t.unit === 10 && t.startTick === 305)).toEqual([expect.objectContaining({ text: '160', kind: 'true', poison: true })]);
    expect(fx.hits.filter((h) => h.target === 10 && h.start === 305)).toEqual([expect.objectContaining({ lost: 160, push: false, blow: false })]);
    // Its chunk, on top of what an earlier blow's still shows.
    expect(fx.drain(10, 305)).toBeGreaterThanOrEqual(160);
    const state: HitState = { x: 0, z: 0, squash: 0, ripple: 0 };
    fx.hitInto(state, 10, 306);
    expect(state.squash).toBe(0);
    expect(fx.bursts.filter((b) => b.unit === 10 && b.start === 305)).toEqual([]);
    // A blow's number has no drop.
    expect(p.texts.filter((t) => t.unit === 10 && t.startTick === 294)).toEqual([expect.objectContaining({ text: '59', poison: false })]);
  });

  it('keeps coming after Shelob’s death, the poison’s four ticks', () => {
    const { p, fx } = aragornFight();
    stepTo(p, fx, 395);
    const ticks = p.combat.events.filter((e) => e.type === 'damage' && e.poison).map((e) => e.tick);
    expect(ticks).toEqual([305, 335, 365, 395]);
    expect(p.combat.events).toContainEqual({ type: 'death', tick: 308, unit: 1, executedBy: null });
  });
});

describe('Wounded', () => {
  it('marks the label from its status event until it expires, and draws nothing on the board', () => {
    const fight = createCombat({ seed: 53, stage: 2, teams: fightBoards('lair', 'full', 53) });
    const marked = () => STATUSES.filter((s) => hasStatus(fight.state.units[10]!, s));
    while (fight.tick < 274) fight.step();
    expect(marked()).not.toContain('wounded');
    fight.step();
    expect(marked()).toContain('wounded');
    while (fight.tick < 394) fight.step();
    expect(marked()).toContain('wounded');
    fight.step();
    expect(marked()).not.toContain('wounded');
  });

  it('goes from the label as its unit dies', () => {
    const fight = createCombat({ seed: 40, stage: 2, teams: fightBoards('lair', 'gaps', 40) });
    while (fight.tick < 302) fight.step();
    expect(hasStatus(fight.state.units[14]!, 'wounded')).toBe(true);
    fight.step();
    expect(fight.state.units[14]!.alive).toBe(false);
    expect(hasStatus(fight.state.units[14]!, 'wounded')).toBe(false);
  });

  it('shows a heal on a Wounded unit as the Health it restored', () => {
    const { p, fx } = aragornFight();
    stepTo(p, fx, 391);
    const heals = p.combat.events.filter((e) => e.type === 'heal' && e.tick === 391);
    expect(heals).toEqual([
      { type: 'heal', tick: 391, source: 10, target: 10, amount: 120, gift: null },
      { type: 'heal', tick: 391, source: 10, target: 8, amount: 240, gift: null },
    ]);
    expect(p.texts.filter((t) => t.startTick === 391 && t.kind === 'heal').map((t) => [t.unit, t.text])).toEqual([
      [10, '+120'],
      [8, '+240'],
    ]);
  });
});

describe('the card’s poisoned and Wounded lines', () => {
  it('name the poisoner and its damage a second, and Wounded’s cut, while they last', () => {
    const fight = createCombat({ seed: 53, stage: 2, teams: fightBoards('lair', 'full', 53) });
    while (fight.tick < 300) fight.step();
    const lines = statusLines(fight.state.units[10]!, fight.events);
    expect(lines).toContainEqual({ icon: 'poison', text: 'Poisoned by Shelob: 160 true damage a second' });
    expect(lines).toContainEqual({ icon: 'wounded', text: 'Wounded: receives 50% less healing' });
    // Still after her death, which leaves the poison on.
    while (fight.tick < 320) fight.step();
    expect(statusLines(fight.state.units[10]!, fight.events).filter((l) => l.icon === 'poison')).toHaveLength(1);
    while (fight.tick < 395) fight.step();
    expect(statusLines(fight.state.units[10]!, fight.events).filter((l) => l.icon === 'poison' || l.icon === 'wounded')).toEqual([]);
  });
});

describe('the lair preset', () => {
  it('holds all seven Mordor units: Shelob, Shagrat and the Olog-hai in front, Gorbag and the Mouth at the back', () => {
    const at = (id: string) => PRESETS.lair.find((p) => p.unitId === id)!;
    expect(PRESETS.lair.map((p) => p.unitId).toSorted()).toEqual(['gorbag', 'gothmog', 'grishnakh', 'mouth-of-sauron', 'olog-hai', 'shagrat', 'shelob']);
    for (const id of ['shelob', 'shagrat', 'olog-hai']) expect(at(id).row).toBe(3);
    for (const id of ['gothmog', 'grishnakh']) expect(at(id).row).toBe(2);
    for (const id of ['gorbag', 'mouth-of-sauron']) expect(at(id).row).toBe(0);
  });

  it('shows Shelob’s stun, a save by Grace from her poison with its heal cut by Wounded, and a poison kill, against gaps', () => {
    // Seed 40: Mordor at 6 brings 4 grunts; Shelob and Grishnákh leap as Burglars; Shelob stings Gandalf on 213.
    const forty = createCombat({ seed: 40, stage: 2, teams: fightBoards('lair', 'gaps', 40) });
    while (!forty.isOver()) forty.step();
    const events = forty.events;
    expect(events.filter((e) => e.type === 'spawn' && e.tick === 0 && e.unitId === 'orc-grunt')).toHaveLength(4);
    expect(events.filter((e) => e.type === 'dash' && e.kind === 'leap').map((e) => e.type === 'dash' && e.unit).toSorted()).toEqual([1, 4]);
    expect(events).toContainEqual(expect.objectContaining({ type: 'status', tick: 213, source: 1, target: 14, status: 'stun', expiresTick: 258 }));
    expect(events.filter((e) => e.type === 'damage' && e.poison && e.target === 14).map((e) => e.type === 'damage' && [e.tick, e.amount, e.savedBy])).toEqual([
      [243, 176, null],
      [273, 97, 11],
      [303, 176, null],
    ]);
    expect(events).toContainEqual({ type: 'heal', tick: 273, source: 11, target: 14, amount: 173, gift: null });
    expect(events).toContainEqual({ type: 'death', tick: 303, unit: 14, executedBy: null });
  });

  it('shows the poison’s four ticks, after Shelob’s death, and a Wounded heal beside a whole one, against full', () => {
    // Seed 53: see aragornFight.
    const fifty = createCombat({ seed: 53, stage: 2, teams: fightBoards('lair', 'full', 53) });
    while (fifty.tick < 395) fifty.step();
    expect(fifty.events).toContainEqual(expect.objectContaining({ type: 'cast', tick: 260, unit: 1, ability: 'Sting of Shelob', releaseTick: 275 }));
    expect(fifty.events.filter((e) => e.type === 'damage' && e.poison).map((e) => e.tick)).toEqual([305, 335, 365, 395]);
    expect(fifty.events).toContainEqual({ type: 'death', tick: 308, unit: 1, executedBy: null });
    expect(fifty.events).toContainEqual({ type: 'heal', tick: 391, source: 10, target: 10, amount: 120, gift: null });
  });
});
