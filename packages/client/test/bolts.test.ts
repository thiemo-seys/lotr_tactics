// Spell bolts (docs/viewer-spec.md section 5, Spell bolts): an ability's projectile of kind `bolt`
// flying straight to a unit, as living fire kindled at its caster's hand through the wind-up and
// striking each unit it reaches. The fight is a real one, the full board against the gaps board on
// seed 1, where Alatar (id 15) casts Blue fire on 190, released on 205, and its damage lands on
// three of the units it locks; the test pins the events it relies on first.

import { TICKS_PER_SECOND, createCombat, type CastEvent, type DamageEvent } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { BOLT_LOOKS } from '../src/bolt-looks.js';
import { Bolts, isSpellBolt, type Kindle } from '../src/bolts.js';
import { fightBoards } from '../src/boards.js';
import { DROP_TICKS } from '../src/drops.js';
import type { Missile } from '../src/effect-types.js';
import { Effects } from '../src/effects.js';
import { ABILITY_LOOKS } from '../src/look.js';
import { Playback } from '../src/playback.js';

const T = TICKS_PER_SECOND;

const missile = (kind: Missile['kind'], lob: boolean): Missile => ({ start: 0, end: 10, kind, colour: 0, from: 0, to: 1, toX: 0, toZ: 0, lob });

describe('a spell bolt', () => {
  it('is a bolt flying straight, not a lobbed one, a fireball, a stone or an arrow', () => {
    expect(isSpellBolt(missile('bolt', false))).toBe(true);
    expect(isSpellBolt(missile('bolt', true))).toBe(false);
    for (const kind of ['fireball', 'stone', 'arrow'] as const) expect(isSpellBolt(missile(kind, false))).toBe(false);
  });

  it('kindles at the hand from a moment after the cast, grown by BOLT_LOOKS.kindle.grow, gone as it leaves, and drops with an interrupt', () => {
    const bolts = new Bolts();
    const { delay, grow } = BOLT_LOOKS.kindle;
    const kindle: Kindle = { start: 100, end: 115, unit: 0, release: 115, colour: 0, dropped: null };
    expect(bolts.kindleAt(kindle, 100)).toBe(0);
    expect(bolts.kindleAt(kindle, 100 + (delay + grow / 2) * T)).toBeGreaterThan(0.5);
    expect(bolts.kindleAt(kindle, 100 + (delay + grow) * T)).toBeCloseTo(1);
    expect(bolts.kindleAt(kindle, 115)).toBe(0);
    const dropped = { ...kindle, dropped: 112, end: 112 + DROP_TICKS };
    expect(bolts.kindleAt(dropped, 112 + DROP_TICKS / 2)).toBeCloseTo(0.5);
    expect(bolts.kindleAt(dropped, 112 + DROP_TICKS)).toBe(0);
  });
});

describe("Alatar's Blue fire", () => {
  it('kindles at his hand from his cast, and strikes each unit it hops to as its damage lands, once', () => {
    const p = new Playback(createCombat({ seed: 1, stage: 2, teams: fightBoards('full', 'gaps', 1) }));
    p.playing = false;
    const fx = new Effects(p);
    let cast: CastEvent | undefined;
    const hits: DamageEvent[] = [];
    const struck = new Set<string>();
    while (!p.combat.isOver() && (cast === undefined || p.combat.tick < cast.releaseTick + 30)) {
      const events = p.step();
      fx.update();
      cast ??= events.find((e): e is CastEvent => e.type === 'cast' && e.ability === 'Blue fire');
      if (cast === undefined) continue;
      if (events.includes(cast)) {
        expect(cast).toMatchObject({ unit: 15, tick: 190, releaseTick: 205 });
        expect(fx.bolts.kindles).toContainEqual({ start: 190, end: 205 + BOLT_LOOKS.kindle.sparkSeconds * T, unit: 15, release: 205, colour: ABILITY_LOOKS.alatar!.colour, dropped: null });
      }
      hits.push(...events.filter((e): e is DamageEvent => e.type === 'damage' && e.source === 15 && e.kind === 'ability'));
      for (const s of fx.bolts.strikes) struck.add(`${s.unit} ${s.start}`);
    }
    expect(hits.map((h) => [h.target, h.tick])).toEqual([
      [5, 213],
      [4, 218],
      [3, 220],
    ]);
    expect(struck).toEqual(new Set(hits.map((h) => `${h.target} ${h.tick}`)));
    const strike = fx.bolts.strikes.find((s) => s.unit === 3)!;
    expect(strike).toMatchObject({ start: 220, end: 220 + BOLT_LOOKS.strike.scorchSeconds * T, colour: ABILITY_LOOKS.alatar!.colour });
  });
});
