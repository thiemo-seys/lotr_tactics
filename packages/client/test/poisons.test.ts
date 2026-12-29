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

const boromirFight = () => fight('full', 1630);

const woundedHealFight = () => fight('stars', 1630);

const gandalfFight = () => fight('gaps', 1630);

describe('the drops of venom', () => {
  it('fall from a poisoned unit from its poison’s status event until the poison expires', () => {
    const { p, fx } = boromirFight();
    stepTo(p, fx, 283);
    expect(p.combat.events).toContainEqual(status(283, 1, 12, 'poison', 160, 403));
    expect(p.combat.events).toContainEqual(status(283, 1, 12, 'wounded', 50, 403));
    expect(p.combat.events).toContainEqual(expect.objectContaining({ type: 'status', tick: 283, target: 12, status: 'stun', expiresTick: 328 }));
    expect(fx.poisons.drips).toEqual([{ start: 283, end: 403 + LIFE, unit: 12, until: 403, died: Infinity }]);
    const drip = fx.poisons.drips[0]!;
    const drop: DropState = { fall: 0, size: 0, ring: -1 };
    expect(fx.poisons.dropInto(drop, drip, 0, 283)).toBe(true);
    expect(drop).toEqual({ fall: 0, size: 0, ring: -1 });
    expect(fx.poisons.dropInto(drop, drip, 0, 283 + POISON_LOOKS.drop.gather * T)).toBe(true);
    expect(drop).toEqual({ fall: 0, size: 1, ring: -1 });
    fx.poisons.dropInto(drop, drip, 0, 283 + (POISON_LOOKS.drop.gather + POISON_LOOKS.drop.fall / 2) * T);
    expect(drop.fall).toBeGreaterThan(0);
    expect(drop.fall).toBeLessThan(0.5);
    fx.poisons.dropInto(drop, drip, 0, 283 + (POISON_LOOKS.drop.gather + POISON_LOOKS.drop.fall) * T);
    expect(drop).toEqual({ fall: 1, size: 0, ring: 0 });
    expect(fx.poisons.dropInto(drop, drip, 0, 283 + LIFE)).toBe(false);
    expect(DROP_GAP).toBe(T / POISON_LOOKS.drop.rate);
    expect(fx.poisons.lastDrop(drip, 308)).toBe(Math.floor(25 / DROP_GAP));
    expect(fx.poisons.lastDrop(drip, 428)).toBe(Math.floor((403 - 283 - 1e-9) / DROP_GAP));
    expect(fx.poisons.dropInto(drop, drip, Math.ceil(120 / DROP_GAP), 408)).toBe(false);
    expect(fx.poisons.poisoned(12, 402)).toBe(true);
    expect(fx.poisons.poisoned(12, 403)).toBe(false);
    expect(fx.poisons.poisoned(1, 308)).toBe(false);
    stepTo(p, fx, 403 + LIFE);
    expect(fx.poisons.drips).toEqual([]);
  });

  it('stop at the unit’s death, shrinking away', () => {
    const { p, fx } = gandalfFight();
    stepTo(p, fx, 302);
    expect(p.combat.events).toContainEqual(status(212, 1, 14, 'poison', 160, 332));
    expect(p.combat.events.filter((e) => e.type === 'death' && (e.unit === 14 || e.unit === 1))).toEqual([
      { type: 'death', tick: 213, unit: 1, executedBy: null },
      { type: 'death', tick: 302, unit: 14, executedBy: null },
    ]);
    const drip = fx.poisons.drips.find((d) => d.unit === 14)!;
    expect(drip).toMatchObject({ start: 212, until: 332, died: 302, end: 302 + SHRINK });
    const drop: DropState = { fall: 0, size: 0, ring: -1 };
    const k = fx.poisons.lastDrop(drip, 302);
    expect(k).toBe(Math.floor((302 - 212 - 1e-9) / DROP_GAP));
    expect(fx.poisons.dropInto(drop, drip, k + 1, 304)).toBe(false);
    const at = (time: number) => (fx.poisons.dropInto(drop, drip, k, time) ? drop.size : -1);
    expect(at(302 + SHRINK / 2)).toBeLessThan(at(302));
    expect(at(302)).toBe(1);
    expect(fx.poisons.dropInto(drop, drip, k, 302 + SHRINK)).toBe(false);
    expect(fx.poisons.poisoned(14, 302)).toBe(false);
  });

  it('draw one fall for several poisons on a unit, to the latest one’s expiry', () => {
    const events: CombatEvent[] = [status(10, 1, 5, 'poison', 160, 130), status(70, 2, 5, 'poison', 160, 190), status(200, 1, 5, 'poison', 160, 320)];
    const playback = { combat: { events }, time: 0 } as unknown as Playback;
    const poisons = new Poisons(playback);
    poisons.update(false);
    expect(poisons.drips).toEqual([
      { start: 10, end: 190 + LIFE, unit: 5, until: 190, died: Infinity },
      { start: 200, end: 320 + LIFE, unit: 5, until: 320, died: Infinity },
    ]);
  });

  it('are a still bead at the chest under reduced motion', () => {
    const { p, fx } = boromirFight();
    fx.still = true;
    stepTo(p, fx, 308);
    expect(fx.poisons.still).toBe(true);
    const drip = fx.poisons.drips[0]!;
    expect(fx.poisons.beadSize(drip, 283)).toBe(0);
    expect(fx.poisons.beadSize(drip, 283 + POISON_LOOKS.bead.grow * T)).toBe(1);
    expect(fx.poisons.beadSize(drip, 398)).toBe(1);
    expect(fx.poisons.beadSize(drip, 403 + SHRINK)).toBe(0);
  });
});

describe('a poison’s damage', () => {
  it('shows its number with a drop and its chunk, with no push, squash or sparks', () => {
    const { p, fx } = boromirFight();
    stepTo(p, fx, 313);
    const tick = { type: 'damage', tick: 313, source: 1, target: 12, amount: 160, absorbed: 0, damageType: 'true', crit: false, kind: 'ability', savedBy: null, poison: true };
    expect(p.combat.events).toContainEqual(tick);
    expect(p.texts.filter((t) => t.unit === 12 && t.startTick === 313)).toEqual([expect.objectContaining({ text: '160', kind: 'true', poison: true })]);
    expect(fx.hits.filter((h) => h.target === 12 && h.start === 313)).toEqual([expect.objectContaining({ lost: 160, push: false, blow: false })]);
    expect(fx.drain(12, 313)).toBeGreaterThanOrEqual(160);
    const state: HitState = { x: 0, z: 0, squash: 0 };
    fx.hitInto(state, 12, 314);
    expect(state.squash).toBe(0);
    expect(fx.bursts.filter((b) => b.unit === 12 && b.start === 313)).toEqual([]);
    expect(p.texts.filter((t) => t.unit === 12 && t.startTick === 293)).toEqual([expect.objectContaining({ text: '79', poison: false })]);
  });

  it('keeps coming after Shelob’s death, the poison’s four ticks', () => {
    const { p, fx } = boromirFight();
    stepTo(p, fx, 403);
    const ticks = p.combat.events.filter((e) => e.type === 'damage' && e.poison).map((e) => e.tick);
    expect(ticks).toEqual([313, 343, 373, 403]);
    expect(p.combat.events).toContainEqual({ type: 'death', tick: 338, unit: 1, executedBy: null });
  });
});

describe('Wounded', () => {
  it('marks the label from its status event until it expires, and draws nothing on the board', () => {
    const fight = createCombat({ seed: 1630, stage: 2, teams: fightBoards('lair', 'full', 1630) });
    const marked = () => STATUSES.filter((s) => hasStatus(fight.state.units[12]!, s));
    while (fight.tick < 282) fight.step();
    expect(marked()).not.toContain('wounded');
    fight.step();
    expect(marked()).toContain('wounded');
    while (fight.tick < 402) fight.step();
    expect(marked()).toContain('wounded');
    fight.step();
    expect(marked()).not.toContain('wounded');
  });

  it('goes from the label as its unit dies', () => {
    const fight = createCombat({ seed: 1630, stage: 2, teams: fightBoards('lair', 'gaps', 1630) });
    while (fight.tick < 301) fight.step();
    expect(hasStatus(fight.state.units[14]!, 'wounded')).toBe(true);
    fight.step();
    expect(fight.state.units[14]!.alive).toBe(false);
    expect(hasStatus(fight.state.units[14]!, 'wounded')).toBe(false);
  });

  it('shows a heal on a Wounded unit as the Health it restored', () => {
    const { p, fx } = woundedHealFight();
    stepTo(p, fx, 194);
    const heals = p.combat.events.filter((e) => e.type === 'heal' && e.tick === 194);
    expect(heals).toEqual([
      { type: 'heal', tick: 194, source: 12, target: 9, amount: 540, gift: null },
      { type: 'heal', tick: 194, source: 12, target: 15, amount: 540 / 2, gift: null },
    ]);
    expect(p.texts.filter((t) => t.startTick === 194 && t.kind === 'heal').map((t) => [t.unit, t.text])).toEqual([
      [9, '+540'],
      [15, '+270'],
    ]);
  });
});

describe('the card’s poisoned and Wounded lines', () => {
  it('name the poisoner and its damage a second, and Wounded’s cut, while they last', () => {
    const fight = createCombat({ seed: 1630, stage: 2, teams: fightBoards('lair', 'full', 1630) });
    while (fight.tick < 308) fight.step();
    const lines = statusLines(fight.state.units[12]!, fight.events);
    expect(lines).toContainEqual({ icon: 'poison', text: 'Poisoned by Shelob: 160 true damage a second' });
    expect(lines).toContainEqual({ icon: 'wounded', text: 'Wounded: receives 50% less healing' });
    while (fight.tick < 328) fight.step();
    expect(statusLines(fight.state.units[12]!, fight.events).filter((l) => l.icon === 'poison')).toHaveLength(1);
    while (fight.tick < 403) fight.step();
    expect(statusLines(fight.state.units[12]!, fight.events).filter((l) => l.icon === 'poison' || l.icon === 'wounded')).toEqual([]);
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
    const gaps = createCombat({ seed: 1630, stage: 2, teams: fightBoards('lair', 'gaps', 1630) });
    while (!gaps.isOver()) gaps.step();
    const events = gaps.events;
    expect(events.filter((e) => e.type === 'spawn' && e.tick === 0 && e.unitId === 'orc-grunt')).toHaveLength(4);
    expect(events.filter((e) => e.type === 'dash' && e.kind === 'leap').map((e) => e.type === 'dash' && e.unit).toSorted()).toEqual([1, 4]);
    expect(events).toContainEqual(expect.objectContaining({ type: 'status', tick: 212, source: 1, target: 14, status: 'stun', expiresTick: 257 }));
    expect(events.filter((e) => e.type === 'damage' && e.poison && e.target === 14).map((e) => e.type === 'damage' && [e.tick, e.amount, e.savedBy])).toEqual([
      [242, 176, null],
      [272, 157, 11],
      [302, 176, null],
    ]);
    expect(events).toContainEqual({ type: 'heal', tick: 272, source: 11, target: 14, amount: 173, gift: null });
    expect(events).toContainEqual({ type: 'death', tick: 302, unit: 14, executedBy: null });
  });

  it('shows the poison’s four ticks, after Shelob’s death, and a Wounded heal beside a whole one, against stars', () => {
    const stars = createCombat({ seed: 1630, stage: 2, teams: fightBoards('lair', 'stars', 1630) });
    while (stars.tick < 211) stars.step();
    expect(stars.events).toContainEqual(expect.objectContaining({ type: 'cast', tick: 76, unit: 1, ability: 'Sting of Shelob', releaseTick: 91 }));
    expect(stars.events.filter((e) => e.type === 'damage' && e.poison).map((e) => e.tick)).toEqual([121, 151, 181, 211]);
    expect(stars.events).toContainEqual({ type: 'death', tick: 94, unit: 1, executedBy: null });
    expect(stars.events).toContainEqual({ type: 'heal', tick: 194, source: 12, target: 15, amount: 540 / 2, gift: null });
    expect(stars.events).toContainEqual({ type: 'heal', tick: 194, source: 12, target: 9, amount: 540, gift: null });
  });
});
