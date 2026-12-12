// Signature strikes (docs/viewer-spec.md section 5, Signature strikes): a blow struck at the enemies'
// hexes round its caster, in a cone from it or on an area, as its hexes heating through the wind-up,
// flashing white-hot as each lands and cooling to cracks, and its blow: a swing round the caster
// through the angle its hexes take up, a burning shockwave and cracks, in place of the shockwave
// Effects draws for another cast. The fights are real ones, and the tests pin the events they rely on
// first: the tanks against the mixed board on seed 1, where Gimli (id 1) casts And my axe! on 190 to
// land on 202; and the full board against the items one on seed 1, where Gandalf (id 16) stuns Dáin
// (id 1) on 208, in the wind-up of the Iron Hills he cast on 202.

import { TICKS_PER_SECOND, createCombat, type CastAim, type CastEvent, type CombatEvent } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { fightBoards, type BoardChoice } from '../src/boards.js';
import { DROP_TICKS } from '../src/drops.js';
import { Effects } from '../src/effects.js';
import { HEX_REACH, HEX_SPACING, hexToWorld } from '../src/layout.js';
import { ABILITY_LOOKS } from '../src/look.js';
import { Playback } from '../src/playback.js';
import { STRIKE_LOOKS } from '../src/strike-looks.js';
import { Strikes, arcOf, isStrike, swingAt, type BlowState, type HeatState, type MoltenHex, type StrikeBlow } from '../src/strikes.js';

const T = TICKS_PER_SECOND;
const TURN = Math.PI * 2;
const heat = (): HeatState => ({ heat: 0, flash: 0, cool: 0 });
const blowState = (): BlowState => ({ gather: 0, trail: 0, age: 0, wave: 0, cracks: 0 });

/** An aim with what isStrike reads. */
function aim(select: CastAim['select'], delivery: CastAim['delivery'], side: CastAim['side'] = 'enemy', hexes = 1): CastAim {
  return { step: 0, select, side, delivery, units: [], hexes: Array.from({ length: hexes }, () => ({ hex: { q: 0, r: 0 }, landTick: 10 })), hits: 1, hitGap: 0, centre: null } as CastAim;
}

/** A fight stepped to the cast of `ability` by `unit`, with its effects; the events from it on are kept as it is stepped on. */
function toCast(a: BoardChoice, b: BoardChoice, ability: string, unit: number): { p: Playback; fx: Effects; cast: CastEvent } {
  const p = new Playback(createCombat({ seed: 1, stage: 2, teams: fightBoards(a, b, 1) }));
  p.playing = false;
  const fx = new Effects(p);
  for (;;) {
    const cast = p.step().find((e): e is CastEvent => e.type === 'cast' && e.ability === ability && e.unit === unit);
    fx.update();
    if (cast !== undefined) return { p, fx, cast };
  }
}

function stepTo(p: Playback, fx: Effects, tick: number): CombatEvent[] {
  const events: CombatEvent[] = [];
  while (p.combat.tick < tick && !p.combat.isOver()) events.push(...p.step());
  fx.update();
  return events;
}

describe('a signature strike', () => {
  it("is a blow struck at the enemies' hexes round its caster, in a cone or on an area, and not a line, a projectile, a lob or an ally aim", () => {
    for (const select of ['adjacentEnemies', 'enemiesWithin', 'cone', 'area'] as const) expect(isStrike(aim(select, 'strike'))).toBe(true);
    expect(isStrike(aim('line', 'strike'))).toBe(false);
    expect(isStrike(aim('area', 'lob'))).toBe(false);
    expect(isStrike(aim('line', 'projectile'))).toBe(false);
    expect(isStrike(aim('alliesWithin', 'strike', 'ally'))).toBe(false);
    expect(isStrike(aim('target', 'strike', 'enemy', 0))).toBe(false);
  });

  it('swings through the angle its hexes take up, the other way from their widest gap, padded at each end, a whole turn when they are all round it', () => {
    const { pad } = STRIKE_LOOKS.swing;
    const at = (angle: number) => ({ x: Math.cos(angle) * 2, z: Math.sin(angle) * 2 });
    const quarter = arcOf({ x: 0, z: 0 }, [at(0), at(Math.PI / 2)]);
    expect(quarter.from).toBeCloseTo(-pad);
    expect(quarter.span).toBeCloseTo(Math.PI / 2 + 2 * pad);
    // Either side of the half-turn: the short way across it, not round.
    const across = arcOf({ x: 0, z: 0 }, [at(Math.PI - 0.2), at(-Math.PI + 0.2)]);
    expect(across.span).toBeCloseTo(0.4 + 2 * pad);
    expect(across.from).toBeCloseTo(Math.PI - 0.2 - pad);
    // All round it: a whole turn. Its own hex, at its feet, doesn't count.
    const ring = Array.from({ length: 6 }, (_, i) => at((i / 6) * TURN));
    expect(arcOf({ x: 0, z: 0 }, [...ring, { x: 0, z: 0 }]).span).toBeCloseTo(TURN);
  });

  it('swings from STRIKE_LOOKS.swing.lead before the blow to its follow after, smoothly', () => {
    const blow = { release: 100 } as StrikeBlow;
    const { lead, follow } = STRIKE_LOOKS.swing;
    expect(swingAt(blow, 100 - lead * T)).toBe(0);
    expect(swingAt(blow, 100 + follow * T)).toBe(1);
    let last = 0;
    for (let t = 100 - lead * T + 0.5; t < 100 + follow * T; t += 0.5) {
      expect(swingAt(blow, t)).toBeGreaterThan(last);
      last = swingAt(blow, t);
    }
  });

  it('heats each hex through the wind-up, flashes it white-hot as it lands and cools it to cracks, and drops it with an interrupt without a flash', () => {
    const strikes = new Strikes();
    const hex: MoltenHex = { start: 100, end: 112 + STRIKE_LOOKS.hexes.cool * T, x: 0, z: 0, land: 112, colour: 0xffa040, seed: 0, dropped: null };
    expect(strikes.heatInto(heat(), hex, 100).heat).toBe(0);
    expect(strikes.heatInto(heat(), hex, 106).heat).toBeCloseTo(0.5);
    expect(strikes.heatInto(heat(), hex, 112)).toEqual({ heat: 0, flash: 1, cool: 0 });
    const cooling = strikes.heatInto(heat(), hex, 112 + 0.4 * STRIKE_LOOKS.hexes.cool * T);
    expect(cooling.flash).toBe(0);
    expect(cooling.cool).toBeGreaterThan(0.5);
    expect(strikes.heatInto(heat(), hex, hex.end).cool).toBe(0);
    const dropped = { ...hex, dropped: 106, end: 106 + DROP_TICKS };
    // Half of what it had reached by then, halfway through the drop.
    expect(strikes.heatInto(heat(), dropped, 106 + DROP_TICKS / 2).heat).toBeCloseTo(((6 + DROP_TICKS / 2) / 12) * 0.5);
    expect(strikes.heatInto(heat(), dropped, 112)).toEqual({ heat: 0, flash: 0, cool: 0 });
  });
});

describe("Gimli's And my axe!", () => {
  it('heats the six hexes round him from his cast and lands its blow on them, swinging a whole turn round him', () => {
    const { p, fx, cast } = toCast('tanks', 'mixed', 'And my axe!', 1);
    expect(cast).toMatchObject({ tick: 190, releaseTick: 202 });
    const strike = cast.aims[0]!;
    expect(strike).toMatchObject({ select: 'adjacentEnemies', delivery: 'strike' });
    const colour = ABILITY_LOOKS.gimli!.colour;
    const hexes = fx.strikes.hexes.filter((h) => h.start === 190);
    expect(hexes.map((h) => ({ x: h.x, z: h.z, land: h.land, colour: h.colour }))).toEqual(strike.hexes.map((h) => ({ ...hexToWorld(h.hex), land: h.landTick, colour })));
    const centre = hexToWorld(strike.centre!);
    const blow = fx.strikes.blows.find((b) => b.unit === 1)!;
    expect(blow).toMatchObject({ start: 190, release: 202, x: centre.x, z: centre.z, cx: centre.x, cz: centre.z, cone: false, colour, dropped: null });
    expect(blow.reach).toBeCloseTo(HEX_SPACING + HEX_REACH);
    expect(blow.span).toBeCloseTo(TURN);
    // Its telegraph stays; it has no shockwave rings or burst of its own.
    expect(fx.marks.filter((m) => m.start === 190 && m.colour === colour).length).toBe(6);
    stepTo(p, fx, 203);
    expect(fx.rings.filter((r) => r.colour === colour)).toEqual([]);
    expect(fx.bursts.filter((b) => b.unit === null && b.colour === colour)).toEqual([]);
    // As it lands: the swing's trail is whole, the shockwave and cracks set off.
    const at = fx.strikes.blowInto(blowState(), blow, 202);
    expect(at).toMatchObject({ gather: 0, trail: 1, age: 0, wave: 0, cracks: 0 });
    expect(fx.strikes.blowInto(blowState(), blow, 196).gather).toBeGreaterThan(0);
  });
});

describe("Dáin's Iron Hills, interrupted", () => {
  it('drops its hexes and its gathering over DROP_TICKS from the stun, and nothing of its blow lands', () => {
    const { p, fx, cast } = toCast('full', 'items', 'Iron Hills', 1);
    expect(cast).toMatchObject({ tick: 202, releaseTick: 214 });
    const events = stepTo(p, fx, 208);
    expect(events).toContainEqual({ type: 'interrupt', tick: 208, unit: 1, source: 16, castTick: 202 });
    const hexes = fx.strikes.hexes.filter((h) => h.start === 202 && h.colour === ABILITY_LOOKS.dain!.colour);
    expect(hexes.length).toBe(6);
    for (const h of hexes) expect(h).toMatchObject({ dropped: 208, end: 208 + DROP_TICKS });
    const blow = fx.strikes.blows.find((b) => b.unit === 1 && b.start === 202)!;
    expect(blow).toMatchObject({ dropped: 208, end: 208 + DROP_TICKS });
    expect(fx.strikes.blowInto(blowState(), blow, 208 + DROP_TICKS / 2).gather).toBeGreaterThan(0);
    expect(fx.strikes.blowInto(blowState(), blow, 208 + DROP_TICKS)).toMatchObject({ gather: 0, trail: 0, wave: -1, cracks: -1 });
  });
});
