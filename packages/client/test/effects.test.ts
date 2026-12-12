// Which effects are live at a display time, and how far through (docs/viewer-spec.md section 5, Effects).

import { GIFTS, MELEE_TEMPLATES, MONSTERS, TICKS_PER_SECOND, UNITS, createCombat, type AttackEvent, type CastEvent, type Combat, type PlacedUnit, type CombatEvent, type DamageEvent, type GiftEvent, type GiftId, type GiftTier } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { AURA_LOOKS } from '../src/aura-looks.js';
import { auraInto, type AuraState } from '../src/auras.js';
import { PRESETS, fightBoards, type BoardChoice } from '../src/boards.js';
import { DROP_TICKS, Effects, HIT_STOP_TICKS, TEAM_HALVES, abilityLook, abilityOf, damageTypeOf, fizzleColour, shotLook, sweepHead, sweepLight, sweepShareAt, type ColumnState, type GiftRingState, type SweepState, type HitState, type StatusRing, type MarkState, type MissileState, type ScreenState, type StunState, type Vec3Out } from '../src/effects.js';
import { BOARD_EXTENT, hexToWorld } from '../src/layout.js';
import { ABILITY_LOOKS, EFFECTS, GIFT_FX, SHOT_LOOKS } from '../src/look.js';
import { FIGHT_OPENING, Playback } from '../src/playback.js';
import { SHIELD_LOOKS } from '../src/shield-looks.js';

const T = TICKS_PER_SECOND;

/** A fight between two boards, with its effects, stepped by hand. */
function fight(a: BoardChoice, b: BoardChoice, seed: number, wrap: (combat: Combat) => Combat = (c) => c, stage = 2): { p: Playback; fx: Effects } {
  const p = new Playback(wrap(createCombat({ seed, stage, teams: fightBoards(a, b, seed) })));
  p.playing = false;
  return { p, fx: new Effects(p) };
}

/** Steps a fight to the first cast of an ability, by `unit` if given, and returns it. */
function toCast(p: Playback, fx: Effects, ability: string, unit?: number): CastEvent {
  for (;;) {
    const cast = p.step().find((e): e is CastEvent => e.type === 'cast' && e.ability === ability && (unit === undefined || e.unit === unit));
    fx.update();
    if (cast !== undefined) return cast;
    if (p.combat.isOver()) throw new Error(`no ${ability}`);
  }
}

/** Steps a fight to a tick. */
function stepTo(p: Playback, fx: Effects, tick: number): CombatEvent[] {
  const events: CombatEvent[] = [];
  while (p.combat.tick < tick && !p.combat.isOver()) events.push(...p.step());
  // Past the end, display time runs on through the afterglow.
  if (p.time < tick) p.time = tick;
  fx.update();
  return events;
}

/** The fight, with each event the sim emits passed through `map`. */
function withEvents(map: (e: CombatEvent) => CombatEvent): (fight: Combat) => Combat {
  return (fight) => {
    const events = fight.events.map(map);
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
        const stepped = fight.step().map(map);
        events.push(...stepped);
        return stepped;
      },
      isOver: () => fight.isOver(),
      result: () => fight.result(),
    };
  };
}

/** The fight, with a `death` event for `unit` added after the sim's own events on `tick`. */
function withDeath(unit: number, tick: number): (fight: Combat) => Combat {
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
        if (fight.tick === tick) stepped.push({ type: 'death', tick, unit, executedBy: null });
        events.push(...stepped);
        return stepped;
      },
      isOver: () => fight.isOver(),
      result: () => fight.result(),
    };
  };
}

const mark = (): MarkState => ({ fill: 0, edge: 0 });
const flight = (): MissileState => ({ fromX: 0, fromZ: 0, toX: 0, toZ: 0, share: 0 });
const hitState = (): HitState => ({ x: 0, z: 0, squash: 0 });

describe('ability looks', () => {
  it('has a colour for every unit’s and monster’s ability, and a projectile for those it looses or lobs', () => {
    const abilities = [...Object.values(UNITS), ...Object.values(MONSTERS).filter((m) => m.ability !== undefined)];
    for (const { id, ability } of abilities) {
      const look = ABILITY_LOOKS[id];
      expect(look, id).toBeDefined();
      if (ability!.delivery !== 'strike') expect(look!.projectile, id).toBeDefined();
    }
    expect(Object.keys(ABILITY_LOOKS).sort()).toEqual(abilities.map((f) => f.id).sort());
  });

  it('gives an ability not in the table its damage type’s look: physical gold, magic blue-white', () => {
    expect(abilityLook('orc-grunt', 'physical')).toBe(EFFECTS.abilityDefault.physical);
    expect(abilityLook('orc-grunt', 'magic')).toBe(EFFECTS.abilityDefault.magic);
    expect(abilityLook('saruman', 'magic')).toBe(ABILITY_LOOKS.saruman);
  });
});

describe('shot looks', () => {
  it('has a shot for every unit that fires projectiles by its template and every monster that attacks from range, and for nothing else', () => {
    const ranged = [
      ...Object.values(UNITS).filter((u) => !MELEE_TEMPLATES.has(u.template)).map((u) => u.id),
      ...Object.values(MONSTERS).filter((m) => m.stats.range >= 2).map((m) => m.id),
    ];
    expect(ranged.length).toBeGreaterThan(10);
    expect(Object.keys(SHOT_LOOKS).sort()).toEqual([...ranged].sort());
  });

  it('gives a unit not in the table the default shot', () => {
    expect(shotLook('gimli')).toBe(EFFECTS.shot.default);
    expect(shotLook('legolas')).toBe(SHOT_LOOKS.legolas);
  });
});

describe('wind-up', () => {
  it('lights an area’s hexes from the cast, building towards each one’s landTick, then flashes them and fades', () => {
    const { p, fx } = fight('full', 'traits', 1);
    const cast = toCast(p, fx, 'You shall not pass');
    const aim = cast.aims[0]!;
    // Others cast on the same tick, the other side's Gandalf among them; these are this Gandalf's.
    const team = p.combat.state.units[cast.unit]!.team;
    const marks = fx.marks.filter((m) => m.start === cast.tick && m.colour === ABILITY_LOOKS.gandalf!.colour && m.team === team);
    expect(marks.length).toBe(aim.hexes.length);
    for (const [i, h] of aim.hexes.entries()) {
      const m = marks[i]!;
      expect(hexToWorld(h.hex)).toEqual({ x: m.x, z: m.z });
      expect(m).toMatchObject({ start: cast.tick, land: h.landTick, team: p.combat.state.units[cast.unit]!.team, colour: ABILITY_LOOKS.gandalf!.colour });
    }
    const m = marks[0]!;
    // The edge firms up through the wind-up; the fill builds, pulsing.
    const early = fx.markInto(mark(), m, cast.tick + 1).edge;
    const late = fx.markInto(mark(), m, m.land - 0.5).edge;
    expect(late).toBeGreaterThan(early);
    expect(fx.markInto(mark(), m, m.land - 0.5).fill).toBeGreaterThan(fx.markInto(mark(), m, cast.tick).fill - 0.06);
    // A flash on the landing, brighter than the wind-up, fading to nothing over the linger.
    expect(fx.markInto(mark(), m, m.land)).toEqual({ fill: 0.55, edge: 0.9 });
    expect(fx.markInto(mark(), m, m.land + EFFECTS.telegraph.linger * T).fill).toBeCloseTo(0, 10);
    expect(m.end).toBeCloseTo(m.land + EFFECTS.telegraph.linger * T, 10);
    // Gone from the list once over.
    stepTo(p, fx, Math.ceil(m.end));
    expect(fx.marks).not.toContain(m);
  });

  it('draws an aim line from the caster to the unit its projectile flies to, firming up until the release', () => {
    const { p, fx } = fight('tanks', 'archers', 1);
    const cast = toCast(p, fx, "Ranger's shot");
    const target = cast.aims[0]!.units[0]!.unit;
    const lines = fx.aimLines.filter((l) => l.source === cast.unit);
    expect(lines).toEqual([expect.objectContaining({ source: cast.unit, target, start: cast.tick, end: cast.releaseTick })]);
    const line = lines[0]!;
    expect(fx.aimFirmness(line, cast.tick)).toBe(0);
    expect(fx.aimFirmness(line, (cast.tick + cast.releaseTick) / 2)).toBeCloseTo(0.5, 10);
    stepTo(p, fx, cast.releaseTick);
    expect(fx.aimLines).not.toContain(line);
  });

  it('gathers a glow at the caster through the wind-up, gone just after the release', () => {
    const { p, fx } = fight('tanks', 'mixed', 1);
    const cast = toCast(p, fx, 'Fire of Orthanc');
    const gather = fx.gathers.find((g) => g.unit === cast.unit)!;
    expect(gather).toMatchObject({ start: cast.tick, release: cast.releaseTick, colour: ABILITY_LOOKS.saruman!.colour });
    expect(fx.gatherStrength(gather, cast.tick)).toBe(0);
    expect(fx.gatherStrength(gather, cast.releaseTick)).toBe(1);
    expect(fx.gatherStrength(gather, gather.end)).toBe(0);
  });

  it('shows nothing more of a cast whose caster dies in its wind-up', () => {
    // Gandalf casts (full against traits, seed 1); here he dies 5 ticks later, before his release.
    const probe = fight('full', 'traits', 1);
    const cast = toCast(probe.p, probe.fx, 'You shall not pass');
    const team = probe.p.combat.state.units[cast.unit]!.team;
    const { p, fx } = fight('full', 'traits', 1, withDeath(cast.unit, cast.tick + 5));
    toCast(p, fx, 'You shall not pass', cast.unit);
    const marks = fx.marks.filter((m) => m.start === cast.tick && m.colour === ABILITY_LOOKS.gandalf!.colour && m.team === team);
    expect(marks.length).toBeGreaterThan(0);
    stepTo(p, fx, cast.tick + 5);
    expect(marks.every((m) => m.end <= cast.tick + 5)).toBe(true);
    stepTo(p, fx, cast.tick + 6);
    expect(fx.marks.filter((m) => marks.includes(m))).toEqual([]);
    expect(fx.gathers.filter((g) => g.unit === cast.unit)).toEqual([]);
    // Its landing never comes: no shockwave, shake or hit-stop.
    stepTo(p, fx, cast.releaseTick + 2);
    const centre = hexToWorld(cast.aims[0]!.centre!);
    expect(fx.rings.filter((r) => r.colour === ABILITY_LOOKS.gandalf!.colour && r.x === centre.x && r.z === centre.z)).toEqual([]);
    expect(fx.hitStops.filter((s) => s.units[0] === cast.unit)).toEqual([]);
  });
});

describe('an interrupted cast', () => {
  /** A colour's channels, from 0 to 255. */
  const channels = (colour: number) => [(colour >> 16) & 0xff, (colour >> 8) & 0xff, colour & 0xff];

  it('drops its telegraph and glow to nothing over 3 ticks, fizzles, and shows nothing more', () => {
    // The full preset against the items preset, seed 1: team A's Dáin (id 1) casts Iron Hills on 202 at the six hexes
    // round him, to land on its release, 214; team B's Gandalf (id 16) stuns him on 208, interrupting it.
    const { p, fx } = fight('full', 'items', 1);
    const cast = toCast(p, fx, 'Iron Hills', 1);
    expect(cast).toMatchObject({ tick: 202, releaseTick: 214 });
    const look = ABILITY_LOOKS.dain!;
    const aim = cast.aims[0]!;
    const marks = fx.marks.filter((m) => m.start === 202 && m.colour === look.colour && m.team === 'A');
    expect(marks.length).toBe(aim.hexes.length);
    const gather = fx.gathers.find((g) => g.unit === 1 && g.start === 202)!;
    expect(gather).toBeDefined();
    const events = stepTo(p, fx, 208);
    expect(events).toContainEqual({ type: 'interrupt', tick: 208, unit: 1, source: 16, castTick: 202 });
    expect(DROP_TICKS).toBe(3);
    // Each drops evenly from what it showed to nothing over 3 ticks from the interrupt: half by 209.5, ended by 211.
    for (const m of [...marks, gather]) expect(m).toMatchObject({ dropped: 208, end: 211 });
    const m = marks[0]!;
    const shown = (time: number) => fx.markInto(mark(), { ...m, dropped: null }, time);
    expect(fx.markInto(mark(), m, 208)).toEqual(shown(208));
    expect(fx.markInto(mark(), m, 209.5).fill).toBeCloseTo(shown(209.5).fill / 2, 10);
    expect(fx.markInto(mark(), m, 209.5).edge).toBeCloseTo(shown(209.5).edge / 2, 10);
    expect(fx.markInto(mark(), m, 211)).toEqual({ fill: 0, edge: 0 });
    expect(fx.gatherStrength(gather, 209.5)).toBeCloseTo(fx.gatherStrength({ ...gather, dropped: null }, 209.5) / 2, 10);
    expect(fx.gatherStrength(gather, 211)).toBe(0);
    // The fizzle: at the caster, from the interrupt, over 0.3 s, fewer sparks than an impact's, in the ability's colour
    // dulled towards grey and dimmer.
    const fizzle = fx.fizzles.find((f) => f.unit === 1)!;
    expect(fizzle).toMatchObject({ start: 208, end: 208 + 0.3 * T, colour: fizzleColour(look.colour), count: EFFECTS.interrupt.fizzle.count });
    expect(fizzle.count).toBeLessThan(EFFECTS.sparks.count);
    const [before, after] = [channels(look.colour), channels(fizzle.colour)];
    expect(Math.max(...after)).toBeLessThan(Math.max(...before));
    expect(Math.max(...after) - Math.min(...after)).toBeLessThan(Math.max(...before) - Math.min(...before));
    // Gone once over, from the same lists.
    stepTo(p, fx, 211);
    expect(fx.marks.filter((x) => marks.includes(x))).toEqual([]);
    expect(fx.gathers).not.toContain(gather);
    stepTo(p, fx, Math.ceil(fizzle.end));
    expect(fx.fizzles).not.toContain(fizzle);
    // Nothing of it lands: no shockwave or blast round him and no big moment; he dies on 247, still stunned.
    const centre = hexToWorld(aim.centre!);
    const rings = new Set<number>();
    const blasts = new Set<number>();
    while (p.combat.tick < 260) {
      stepTo(p, fx, p.combat.tick + 1);
      for (const r of fx.rings) if (r.x === centre.x && r.z === centre.z && r.colour === look.colour) rings.add(r.start);
      for (const b of fx.bursts) if (b.unit === null && b.x === centre.x && b.z === centre.z && b.colour === look.colour) blasts.add(b.start);
    }
    expect([...rings, ...blasts]).toEqual([]);
    expect(fx.hitStops.filter((h) => h.units[0] === 1)).toEqual([]);
    expect(p.combat.events.filter((e) => e.type === 'damage' && e.source === 1 && e.kind === 'ability' && e.tick < 260)).toEqual([]);
  });

  it('keeps dropping the hexes and glow of a cast interrupted a tick before it lands, with no flash', () => {
    // The full preset against the items preset, seed 1: team B's Dáin (id 10) casts Iron Hills on 197, to land on its
    // release, 209; team A's Gandalf (id 7) stuns him on 208, interrupting it, so the drop runs on past the landing it
    // would have had.
    const { p, fx } = fight('full', 'items', 1);
    stepTo(p, fx, 196);
    const cast = toCast(p, fx, 'Iron Hills', 10);
    expect(cast).toMatchObject({ tick: 197, releaseTick: 209 });
    const marks = fx.marks.filter((m) => m.start === 197 && m.colour === ABILITY_LOOKS.dain!.colour && m.team === 'B');
    expect(marks.length).toBe(cast.aims[0]!.hexes.length);
    expect(marks.every((m) => m.land === 209)).toBe(true);
    const gather = fx.gathers.find((g) => g.unit === 10 && g.start === 197)!;
    expect(stepTo(p, fx, 208)).toContainEqual({ type: 'interrupt', tick: 208, unit: 10, source: 7, castTick: 197 });
    for (const m of [...marks, gather]) expect(m).toMatchObject({ dropped: 208, end: 211 });
    // Past 209, the mark goes on dropping from where its wind-up had got to, and the glow from its strength at the
    // release: a third of the way down by 209, two thirds by 210.
    const m = marks[0]!;
    const atLanding = fx.markInto(mark(), { ...m, dropped: null }, 208.999);
    for (const [time, left] of [
      [209, 2 / 3],
      [210, 1 / 3],
    ] as const) {
      expect(fx.markInto(mark(), m, time).fill).toBeCloseTo(atLanding.fill * left, 2);
      expect(fx.markInto(mark(), m, time).edge).toBeCloseTo(atLanding.edge * left, 2);
      expect(fx.gatherStrength(gather, time)).toBeCloseTo(left, 10);
    }
    expect(fx.markInto(mark(), m, 209).fill).toBeLessThan(0.55 / 2);
  });

  it('drops its aim line to nothing over 3 ticks, and looses no projectile', () => {
    // The full preset against the rohirrim preset, seed 1: team B's Legolas (id 15) casts Flurry on 202, to loose its
    // arrows from 214; team A's Gandalf (id 7) stuns him on 208, interrupting it.
    const { p, fx } = fight('full', 'rohirrim', 1);
    const cast = toCast(p, fx, 'Flurry', 15);
    expect(cast).toMatchObject({ tick: 202, releaseTick: 214 });
    const target = cast.aims[0]!.units[0]!.unit;
    const line = fx.aimLines.find((l) => l.source === 15)!;
    expect(line).toMatchObject({ start: 202, end: 214, target, release: 214, dropped: null });
    expect(fx.missiles.filter((x) => x.from === 15).length).toBeGreaterThan(0);
    expect(stepTo(p, fx, 208)).toContainEqual({ type: 'interrupt', tick: 208, unit: 15, source: 7, castTick: 202 });
    expect(line).toMatchObject({ dropped: 208, end: 211 });
    // It firms up as before, 6 of 12 ticks at the interrupt, and drops to nothing over 3 ticks: half by 209.5.
    expect(fx.aimFirmness(line, 208)).toBeCloseTo(6 / 12, 10);
    expect(fx.aimStrength(line, 207)).toBe(1);
    expect(fx.aimStrength(line, 209.5)).toBeCloseTo(0.5, 10);
    expect(fx.aimStrength(line, 211)).toBe(0);
    expect(fx.fizzles).toContainEqual(expect.objectContaining({ unit: 15, start: 208 }));
    // Its arrows never leave, and nothing lands on its target.
    expect(fx.missiles.filter((x) => x.from === 15)).toEqual([]);
    stepTo(p, fx, 235);
    expect(fx.missiles.filter((x) => x.from === 15)).toEqual([]);
    expect(fx.aimLines.filter((l) => l.source === 15)).toEqual([]);
    expect(p.combat.events.filter((e) => e.type === 'damage' && e.source === 15 && e.kind === 'ability')).toEqual([]);
  });

  it('never trails a ribbon for a charge that never sets off, and keeps its reduced-motion fizzle', () => {
    // The traits preset against the rohirrim preset, seed 22: team B's Théoden (id 12) casts Forth Eorlingas! on 207, to
    // charge from 218; team A's Gandalf (id 6) stuns him on 208, interrupting it. Under reduced motion.
    const { p, fx } = fight('traits', 'rohirrim', 22);
    fx.still = true;
    toCast(p, fx, 'Forth Eorlingas!', 12);
    // Not the faint ribbon of a swap of Sam's with him.
    const ribbon = fx.ribbons.find((r) => r.unit === 12 && !r.swap)!;
    expect(ribbon).toMatchObject({ start: 218 });
    const marks = fx.marks.filter((m) => m.start === 207 && m.colour === ABILITY_LOOKS.theoden!.colour && m.team === 'B');
    expect(marks.length).toBe(3);
    stepTo(p, fx, 208);
    expect(ribbon.end).toBeLessThanOrEqual(ribbon.start);
    expect(fx.ribbons).not.toContain(ribbon);
    for (const m of marks) expect(m).toMatchObject({ dropped: 208, end: 211 });
    expect(fx.fizzles).toContainEqual(expect.objectContaining({ unit: 12, start: 208 }));
    // Nothing of the charge until he casts it again on 268.
    while (p.combat.tick < 265) {
      stepTo(p, fx, p.combat.tick + 1);
      expect(fx.ribbons.filter((r) => r.unit === 12 && !r.swap)).toEqual([]);
    }
    expect(fx.marks.filter((x) => marks.includes(x))).toEqual([]);
  });
});

describe('a caster dying with its projectiles or lobs in flight', () => {
  it('lands a projectile loosed before its caster dies, with its sparks, and none loosed after', () => {
    // Legolas's Flurry (tanks against archers, seed 1): released on 172, the first of 5 arrows lands on 177 and
    // the next are loosed 3 ticks apart. Here he dies on 174, after the first has left and before the second.
    const probe = fight('tanks', 'archers', 1);
    const cast = toCast(probe.p, probe.fx, 'Flurry');
    const aim = cast.aims[0]!;
    const { unit: target, landTick } = aim.units[0]!;
    const death = cast.releaseTick + 2;
    expect(death).toBeLessThan(landTick);
    expect(death).toBeLessThan(cast.releaseTick + aim.hitGap);
    const { p, fx } = fight('tanks', 'archers', 1, withDeath(cast.unit, death));
    toCast(p, fx, 'Flurry');
    stepTo(p, fx, death);
    // The first arrow still flies; the rest never leave.
    const own = fx.missiles.filter((m) => m.from === cast.unit);
    expect(own.filter((m) => m.end > m.start).map((m) => m.start)).toEqual([cast.releaseTick]);
    // It lands with its impact, though its caster is dead; the arrows never loosed have none.
    const sparks = new Set<number>();
    const glows = new Set<number>();
    while (p.combat.tick <= landTick + (aim.hits - 1) * aim.hitGap) {
      stepTo(p, fx, p.combat.tick + 1);
      for (const b of fx.bursts) if (b.unit === target && b.colour === EFFECTS.sparks.physical) sparks.add(b.start);
      for (const g of fx.glows) if (g.unit === target && g.size === EFFECTS.impactGlow.size) glows.add(g.start);
    }
    expect([...sparks]).toEqual([landTick]);
    expect([...glows]).toEqual([landTick]);
  });

  it('lands a lob whose caster dies in its flight, with its sparks, the big moment and the screen flash', () => {
    // Saruman's Fire of Orthanc (tanks against mixed, seed 1): a 0.5 s wind-up, released on 205, landing on 228.
    // Here he dies on 206, just after it has left.
    const probe = fight('tanks', 'mixed', 1);
    const cast = toCast(probe.p, probe.fx, 'Fire of Orthanc');
    const land = cast.aims[0]!.hexes[0]!.landTick;
    const death = cast.releaseTick + 1;
    const { p, fx } = fight('tanks', 'mixed', 1, withDeath(cast.unit, death));
    toCast(p, fx, 'Fire of Orthanc');
    stepTo(p, fx, death);
    const lob = fx.missiles.find((m) => m.from === cast.unit && m.lob)!;
    expect(lob).toMatchObject({ start: cast.releaseTick, end: land });
    const events = stepTo(p, fx, land);
    const reached = events.filter((e): e is DamageEvent => e.type === 'damage' && e.source === cast.unit && e.kind === 'ability' && e.tick === land).map((e) => e.target);
    expect(reached.length).toBeGreaterThan(0);
    const colour = ABILITY_LOOKS.saruman!.colour;
    for (const unit of reached) expect(fx.bursts).toContainEqual(expect.objectContaining({ unit, start: land, colour: EFFECTS.sparks.true }));
    // The blast, the scorch, and the big moment: shake, hit-stop and the screen's flash.
    expect(fx.bursts).toContainEqual(expect.objectContaining({ unit: null, start: land, heart: true }));
    expect(fx.scorches).toContainEqual(expect.objectContaining({ start: land }));
    expect(fx.shakes).toContainEqual(expect.objectContaining({ start: land, amplitude: EFFECTS.big.shake }));
    expect(fx.hitStops).toContainEqual(expect.objectContaining({ start: land, units: [cast.unit, ...reached] }));
    expect(fx.flashes).toContainEqual(expect.objectContaining({ start: land, colour }));
  });
});

describe('the end of the fight', () => {
  it('shows nothing of a cast still winding up as the fight ends: no telegraph, ribbon, shockwave or big moment after it', () => {
    // Théoden (id 6) casts Forth Eorlingas! on 252 (tanks against rohirrim, seed 2), to charge on 263; the fight ends on 258.
    const { p, fx } = fight('tanks', 'rohirrim', 2);
    const cast = toCast(p, fx, 'Forth Eorlingas!', 6);
    expect(cast).toMatchObject({ tick: 252 });
    const colour = ABILITY_LOOKS.theoden!.colour;
    const marks = fx.marks.filter((m) => m.start === cast.tick && m.colour === colour);
    const gather = fx.gathers.find((g) => g.unit === cast.unit && g.start === cast.tick)!;
    const ribbon = fx.ribbons.find((r) => r.unit === cast.unit)!;
    expect(marks.length).toBeGreaterThan(0);
    while (!p.combat.isOver()) {
      p.step();
      fx.update();
    }
    const end = p.combat.tick;
    expect(p.ended?.tick).toBe(end);
    expect(end).toBeLessThan(cast.releaseTick);
    expect(p.combat.state.units[cast.unit]!.alive).toBe(true);
    // What was showing ends with the fight; what was to come never does.
    for (const m of marks) expect(m.end).toBeLessThanOrEqual(end);
    expect(gather.end).toBeLessThanOrEqual(end);
    expect(ribbon.end).toBeLessThanOrEqual(ribbon.start);
    // Through the afterglow, none of it is drawn.
    for (const t of [end + 1, end + 15, end + 29]) {
      p.time = t;
      fx.update();
      expect(fx.marks.filter((m) => marks.includes(m))).toEqual([]);
      expect(fx.gathers).not.toContain(gather);
      expect(fx.ribbons).not.toContain(ribbon);
      expect(fx.rings.filter((r) => r.colour === colour)).toEqual([]);
      expect(fx.shakes.filter((s) => s.start > end)).toEqual([]);
      expect(fx.hitStops.filter((s) => s.units[0] === cast.unit)).toEqual([]);
    }
  });

  it('shows nothing of a projectile cast released after the end: no aim line or missile in the afterglow', () => {
    // Legolas casts Flurry on 160 (duel against archers, seed 4), to loose it on 172; the fight ends on 162.
    const { p, fx } = fight('duel', 'archers', 4);
    const cast = toCast(p, fx, 'Flurry');
    const lines = fx.aimLines.filter((l) => l.source === cast.unit);
    const missiles = fx.missiles.filter((m) => m.from === cast.unit);
    expect(lines.length).toBe(1);
    expect(missiles.length).toBe(cast.aims[0]!.hits);
    while (!p.combat.isOver()) {
      p.step();
      fx.update();
    }
    const end = p.combat.tick;
    expect(end).toBeLessThan(cast.releaseTick);
    expect(lines[0]!.end).toBeLessThanOrEqual(end);
    for (const m of missiles) expect(m.end).toBeLessThanOrEqual(m.start);
    p.time = end + 20;
    fx.update();
    expect(fx.aimLines.filter((l) => l.source === cast.unit)).toEqual([]);
    expect(fx.missiles.filter((m) => m.from === cast.unit)).toEqual([]);
    expect(fx.bursts.filter((b) => b.start > end)).toEqual([]);
  });
});

describe('travel', () => {
  it('flies a projectile from the caster’s release to its unit, wherever it is, landing on its landTick', () => {
    const { p, fx } = fight('tanks', 'archers', 1);
    const cast = toCast(p, fx, "Ranger's shot");
    const { unit: target, landTick } = cast.aims[0]!.units[0]!;
    const missiles = fx.missiles.filter((m) => m.start >= cast.releaseTick);
    expect(missiles).toEqual([expect.objectContaining({ kind: 'arrow', from: cast.unit, to: target, start: cast.releaseTick, end: landTick, lob: false })]);
    const missile = missiles[0]!;
    stepTo(p, fx, landTick - 1);
    const half = (cast.releaseTick + landTick) / 2;
    const out = fx.missileInto(flight(), missile, half);
    expect(out.share).toBeCloseTo(0.5, 10);
    expect({ x: out.fromX, z: out.fromZ }).toEqual(p.position(cast.unit, cast.releaseTick));
    expect({ x: out.toX, z: out.toZ }).toEqual(p.position(target, half));
  });

  it('looses one projectile a hit, hitGap ticks apart, for a multi-hit ability', () => {
    const { p, fx } = fight('tanks', 'archers', 1);
    const cast = toCast(p, fx, 'Flurry');
    const aim = cast.aims[0]!;
    expect(aim.hits).toBe(5);
    const own = fx.missiles.filter((m) => m.from === cast.unit);
    const starts = own.map((m) => m.start);
    const ends = own.map((m) => m.end);
    expect(starts).toEqual([0, 1, 2, 3, 4].map((k) => cast.releaseTick + k * aim.hitGap));
    expect(ends).toEqual([0, 1, 2, 3, 4].map((k) => aim.units[0]!.landTick + k * aim.hitGap));
  });

  it('hops a bounce from unit to unit, landing on each one’s landTick, with an aim line to the first only', () => {
    const { p, fx } = fight('tanks', 'random', 25);
    const cast = toCast(p, fx, 'Stone toss');
    const units = cast.aims[0]!.units;
    expect(units.length).toBeGreaterThan(1);
    expect(fx.missiles.filter((m) => m.start >= cast.releaseTick).map((m) => ({ from: m.from, to: m.to, start: m.start, end: m.end, kind: m.kind }))).toEqual(
      units.map((u, i) => ({
        from: i === 0 ? cast.unit : units[i - 1]!.unit,
        to: u.unit,
        start: i === 0 ? cast.releaseTick : units[i - 1]!.landTick,
        end: u.landTick,
        kind: 'stone',
      })),
    );
    expect(fx.aimLines.filter((l) => l.source === cast.unit).map((l) => l.target)).toEqual([units[0]!.unit]);
  });

  it('lobs to the aim’s centre in an arc, landing with its hexes, and leaves a scorch', () => {
    const { p, fx } = fight('tanks', 'mixed', 1);
    const cast = toCast(p, fx, 'Fire of Orthanc');
    const aim = cast.aims[0]!;
    const centre = hexToWorld(aim.centre!);
    const land = aim.hexes[0]!.landTick;
    expect(fx.missiles.filter((m) => m.from === cast.unit)).toEqual([expect.objectContaining({ kind: 'fireball', lob: true, to: null, toX: centre.x, toZ: centre.z, start: cast.releaseTick, end: land })]);
    expect(fx.scorches).toContainEqual(expect.objectContaining({ x: centre.x, z: centre.z, start: land }));
    // The telegraph holds until the lob lands.
    const marks = fx.marks.filter((m) => m.start === cast.tick && m.colour === ABILITY_LOOKS.saruman!.colour);
    expect(marks.length).toBe(aim.hexes.length);
    expect(marks.every((m) => m.land === land)).toBe(true);
  });

  it('trails a ribbon behind a charge from departTick to arriveTick, and lights its hexes in turn', () => {
    const { p, fx } = fight('archers', 'rings', 1);
    const cast = toCast(p, fx, 'Forth Eorlingas!');
    const dash = p.combat.events.find((e) => e.type === 'dash' && e.unit === cast.unit && e.tick === cast.tick);
    if (dash?.type !== 'dash') throw new Error('Théoden should charge');
    expect(fx.ribbons.filter((r) => r.unit === cast.unit)).toEqual([expect.objectContaining({ unit: cast.unit, start: dash.departTick, arrive: dash.arriveTick })]);
    const ribbon = fx.ribbons.find((r) => r.unit === cast.unit)!;
    expect(fx.ribbonStrength(ribbon, dash.departTick + 1)).toBe(1);
    expect(fx.ribbonStrength(ribbon, ribbon.end)).toBe(0);
    expect(fx.marks.filter((m) => m.start === cast.tick).map((m) => m.land)).toEqual(cast.aims[0]!.hexes.map((h) => h.landTick));
  });
});

describe('impact', () => {
  it('bursts sparks at each unit reached, in its damage type’s colour, once the landing comes', () => {
    const { p, fx } = fight('full', 'traits', 1);
    const cast = toCast(p, fx, 'You shall not pass');
    const events = stepTo(p, fx, cast.releaseTick);
    const reached = events.filter((e): e is DamageEvent => e.type === 'damage' && e.source === cast.unit && e.kind === 'ability').map((e) => e.target);
    expect(reached.length).toBeGreaterThan(0);
    // The Ringwraith's Black Breath lands on the same tick, with sparks of its own.
    for (const unit of reached) expect(fx.bursts).toContainEqual(expect.objectContaining({ unit, start: cast.releaseTick, colour: EFFECTS.sparks.magic }));
    // A strike, so its blow spreads out to the aim's hexes from its centre in place of a shockwave (strikes.test.ts).
    const centre = hexToWorld(cast.aims[0]!.centre!);
    expect(fx.strikes.blows.some((b) => b.cx === centre.x && b.cz === centre.z && b.release === cast.releaseTick && b.reach > 3)).toBe(true);
    expect(fx.rings.some((r) => r.x === centre.x && r.z === centre.z && r.start === cast.releaseTick)).toBe(false);
  });

  it('sparks at the target of a ranged basic attack as its shot lands, in the shot’s colour, and not for a melee blow', () => {
    /** Steps to the first basic attack of a kind whose hit lands, and returns it. */
    const firstLanded = (ranged: boolean): { p: Playback; fx: Effects; attack: AttackEvent } => {
      const { p, fx } = fight('archers', 'tanks', 1);
      const attacks: AttackEvent[] = [];
      while (!p.combat.isOver()) {
        // The effects read each tick as the scene does, so a shot is settled on every tick it flies.
        const events = p.step();
        fx.update();
        for (const e of events) {
          if (e.type === 'attack' && e.ranged === ranged) attacks.push(e);
          if (e.type !== 'damage' || e.kind !== 'attack') continue;
          const attack = attacks.find((a) => a.unit === e.source && a.target === e.target && a.hitTick === e.tick);
          if (attack !== undefined) return { p, fx, attack };
        }
      }
      throw new Error('no attack landed');
    };
    const shot = firstLanded(true);
    const shooter = shot.p.combat.state.units[shot.attack.unit]!.unitId;
    // Each shot that lands sparks, so two landing together spark twice.
    expect(shot.fx.bursts.filter((b) => b.unit === shot.attack.target && b.start === shot.attack.hitTick)).toContainEqual(
      expect.objectContaining({ colour: SHOT_LOOKS[shooter]!.colour, count: EFFECTS.shot.impact.count }),
    );
    const blow = firstLanded(false);
    expect(blow.fx.bursts.some((b) => b.unit === blow.attack.target && b.start === blow.attack.hitTick)).toBe(false);
  });

  it('lands on each of a cone’s hexes in a sweep out from the caster, rather than a circle round it', () => {
    // Sauron's Sweep, random against random, seed 2, stage 3.
    const { p, fx } = fight('random', 'random', 2, undefined, 3);
    const cast = toCast(p, fx, 'Sweep');
    const aim = cast.aims[0]!;
    expect(aim.select).toBe('cone');
    // A strike, so its hexes are molten ones (strikes.test.ts), and its blow has no ring round them.
    const hexes = fx.strikes.hexes.filter((h) => h.colour === ABILITY_LOOKS.sauron!.colour);
    expect(hexes.map((h) => ({ x: h.x, z: h.z }))).toEqual(aim.hexes.map((h) => hexToWorld(h.hex)));
    expect(fx.strikes.blows).toContainEqual(expect.objectContaining({ unit: cast.unit, cone: true }));
    expect(fx.rings.filter((r) => r.colour === ABILITY_LOOKS.sauron!.colour)).toEqual([]);
    // The nearest first, as it lands; further ones after.
    const caster = p.position(cast.unit, cast.tick);
    const away = hexes.map((h) => Math.hypot(h.x - caster.x, h.z - caster.z));
    const near = Math.min(...away);
    for (const [i, h] of hexes.entries()) {
      if (away[i]! < near + 0.1) expect(h.land).toBe(aim.hexes[i]!.landTick);
      else expect(h.land).toBeGreaterThan(aim.hexes[i]!.landTick);
    }
  });
  it('sends a wave over the ground from the caster for an ally aim, dimmer than a shockwave, and a glow at each ally reached', () => {
    // Every ally aim over hexes today is a rally round its caster, drawn as a horn (horns.test.ts), so this reads
    // Gothmog's Unleash the Orcs with its rally's aim as one of adjacent allies, which the sim can select.
    const place = (unitId: PlacedUnit['unitId'], col: number, row: number, star: 1 | 2 = 1): PlacedUnit => ({ unitId, star, col, row, items: [] });
    const A = [place('gothmog', 3, 3, 2), place('shagrat', 2, 3), place('grishnakh', 4, 3)];
    const B = [place('beregond', 3, 3), place('bilbo', 4, 3), place('frodo', 2, 3)];
    const asAdjacent = (e: CombatEvent): CombatEvent =>
      e.type === 'cast' ? { ...e, aims: e.aims.map((aim) => (aim.select === 'alliesWithin' ? { ...aim, select: 'adjacentAllies' } : aim)) } : e;
    const p = new Playback(withEvents(asAdjacent)(createCombat({ seed: 1, stage: 2, teams: { A, B } })));
    p.playing = false;
    const fx = new Effects(p);
    const cast = toCast(p, fx, 'Unleash the Orcs');
    const allyAim = cast.aims.find((aim) => aim.side === 'ally' && aim.hexes.length > 0)!;
    const colour = abilityLook('gothmog', damageTypeOf(abilityOf('gothmog')!)).colour;
    const centre = hexToWorld(allyAim.centre!);
    const land = allyAim.hexes[0]!.landTick;
    const waves = fx.rings.filter((r) => r.colour === colour && r.strength === EFFECTS.wave.strength);
    expect(waves).toEqual([expect.objectContaining({ x: centre.x, z: centre.z, start: land })]);
    expect(EFFECTS.wave.strength).toBeLessThan(1);
    const events = stepTo(p, fx, land);
    const team = p.combat.state.units[cast.unit]!.team;
    const buffed = new Set(events.filter((e) => e.type === 'status' && e.source === cast.unit && e.status === 'buff').map((e) => (e.type === 'status' ? e.target : -1)));
    expect(buffed.size).toBeGreaterThan(0);
    const glowing = fx.glows.flatMap((g) => (g.start === land && g.colour === colour && g.unit !== null ? [g.unit] : []));
    expect(new Set(glowing.filter((u) => p.combat.state.units[u]!.team === team))).toEqual(buffed);
  });
});

describe('hits', () => {
  it('pushes and squashes the target, and holds then drains its lost health', () => {
    const { p, fx } = fight('duel', 'duel', 1);
    let hit: DamageEvent | undefined;
    while (hit === undefined) {
      hit = p.step().find((e): e is DamageEvent => e.type === 'damage' && e.amount > e.absorbed);
      fx.update();
    }
    const { target, tick } = hit;
    const lost = hit.amount - hit.absorbed;
    // Pushed 0.22 away at its furthest, and back over 6 ticks.
    const pushes = [1, 1.5, 2, 3].map((dt) => {
      const s = fx.hitInto(hitState(), target, tick + dt);
      return Math.hypot(s.x, s.z);
    });
    expect(Math.max(...pushes)).toBeLessThanOrEqual(EFFECTS.hit.push + 1e-9);
    expect(Math.max(...pushes)).toBeGreaterThan(0.15);
    expect(Math.hypot(fx.hitInto(hitState(), target, tick + 6).x, fx.hitInto(hitState(), target, tick + 6).z)).toBe(0);
    // Away from the attacker.
    const s = fx.hitInto(hitState(), target, tick + 1.2);
    const self = p.position(target, tick);
    const source = p.position(hit.source, tick);
    expect(s.x * (self.x - source.x) + s.z * (self.z - source.z)).toBeGreaterThan(0);
    expect(fx.hitInto(hitState(), target, tick + 1.5).squash).toBeGreaterThan(0);
    // The chunk holds 0.25 s, then drains over 0.35 s.
    expect(fx.drain(target, tick + 0.2 * T)).toBe(lost);
    expect(fx.drain(target, tick + (0.25 + 0.175) * T)).toBeCloseTo(lost / 2, 6);
    expect(fx.drain(target, tick + 0.6 * T)).toBe(0);
  });

  it('pops numbers in from 1.7 times their size to their size over 4 ticks', () => {
    const { fx } = fight('duel', 'duel', 1);
    expect(fx.numberScale(10, 10)).toBeCloseTo(1.7, 10);
    expect(fx.numberScale(10, 12)).toBeGreaterThan(1);
    expect(fx.numberScale(10, 12)).toBeLessThan(1.7);
    expect(fx.numberScale(10, 14)).toBe(1);
    expect(fx.numberScale(10, 30)).toBe(1);
  });
});

describe('big moments', () => {
  it('shakes the camera, holds the caster’s and the units reached’s poses, and flashes the screen for an area of radius 2', () => {
    const { p, fx } = fight('full', 'traits', 1);
    const cast = toCast(p, fx, 'You shall not pass');
    stepTo(p, fx, cast.releaseTick);
    const land = cast.releaseTick;
    expect(fx.shakes).toContainEqual(expect.objectContaining({ start: land, amplitude: EFFECTS.big.shake }));
    expect(fx.flashes).toContainEqual(expect.objectContaining({ start: land, colour: ABILITY_LOOKS.gandalf!.colour }));
    const stop = fx.hitStops.find((s) => s.units[0] === cast.unit)!;
    expect(stop.start).toBe(land);
    expect(stop.units[0]).toBe(cast.unit);
    const shake: Vec3Out = { x: 0, y: 0, z: 0 };
    // By up to 0.14, even with the Ringwraith's big moment on the same tick.
    let most = 0;
    for (let dt = 0; dt < 15; dt += 0.25) {
      fx.shakeInto(shake, land + dt);
      most = Math.max(most, Math.abs(shake.x), Math.abs(shake.y), Math.abs(shake.z));
    }
    expect(most).toBeGreaterThan(0.05);
    expect(most).toBeLessThanOrEqual(EFFECTS.big.shake);
    fx.shakeInto(shake, land + 0.5 * T);
    expect(shake).toEqual({ x: 0, y: 0, z: 0 });
    const screen: ScreenState = { colour: 0, strength: 0 };
    expect(fx.screenInto(screen, land).strength).toBeCloseTo(EFFECTS.big.flash, 10);
    expect(fx.screenInto(screen, stop.start + EFFECTS.big.flashSeconds * T).strength).toBe(0);
    // Hit-stop: the pose holds 0.08 s, then catches up at twice the speed, back in step 0.16 s after.
    for (const unit of stop.units) {
      expect(fx.poseTime(unit, land + 1)).toBe(land);
      expect(fx.poseTime(unit, land + HIT_STOP_TICKS - 0.01)).toBe(land);
      expect(fx.poseTime(unit, land + 1.5 * HIT_STOP_TICKS)).toBeCloseTo(land + HIT_STOP_TICKS, 10);
      expect(fx.poseTime(unit, land + 2 * HIT_STOP_TICKS)).toBe(land + 2 * HIT_STOP_TICKS);
    }
    // Other units don't hold, nor does anything else.
    const bystander = p.combat.state.units.findIndex((u, i) => !stop.units.includes(i));
    expect(fx.poseTime(bystander, land + 1)).toBe(land + 1);
  });

  it('poses units by the playback’s pose time by default, which runs on after the afterglow', () => {
    const { p, fx } = fight('duel', 'duel', 1);
    p.playing = true;
    while (!p.combat.isOver()) p.advance(1 / TICKS_PER_SECOND);
    fx.update();
    p.advance(3);
    // Display time stopped 30 ticks after the end; the winner's clips run on with the pose time.
    expect(p.time).toBe(p.combat.tick + 30);
    expect(p.poseTime).toBeGreaterThan(p.time + 30);
    const winner = p.combat.state.units.findIndex((u) => u.alive);
    expect(fx.poseTime(winner)).toBe(p.poseTime);
  });

  it('keeps a small ability small: no shake, hit-stop or flash', () => {
    const { p, fx } = fight('full', 'items', 1);
    const cast = toCast(p, fx, 'Shield bash');
    stepTo(p, fx, cast.releaseTick + 1);
    expect(fx.shakes.filter((s) => s.start === cast.releaseTick)).toEqual([]);
    expect(fx.hitStops.filter((s) => s.units[0] === cast.unit)).toEqual([]);
    expect(fx.flashes.filter((s) => s.start === cast.releaseTick)).toEqual([]);
  });

  it('has no shake, hit-stop, screen flash or squash under reduced motion, and keeps the rest', () => {
    const { p, fx } = fight('full', 'traits', 1);
    const cast = toCast(p, fx, 'You shall not pass');
    stepTo(p, fx, cast.releaseTick);
    fx.still = true;
    const land = cast.releaseTick;
    expect(fx.shakeInto({ x: 0, y: 0, z: 0 }, land + 1)).toEqual({ x: 0, y: 0, z: 0 });
    expect(fx.screenInto({ colour: 0, strength: 0 }, land).strength).toBe(0);
    expect(fx.poseTime(cast.unit, land + 1)).toBe(land + 1);
    const target = fx.hitStops.find((s) => s.units[0] === cast.unit)!.units[1]!;
    const out = fx.hitInto(hitState(), target, land + 1);
    expect(out.squash).toBe(0);
    expect(Math.hypot(out.x, out.z)).toBeGreaterThan(0);
    expect(fx.marks.length).toBeGreaterThan(0);
    expect(fx.bursts.length).toBeGreaterThan(0);
  });
});

describe('statuses', () => {
  it('circles stars round a stunned unit’s head while its stun lasts', () => {
    const { p, fx } = fight('full', 'traits', 1);
    const cast = toCast(p, fx, 'You shall not pass');
    const events = stepTo(p, fx, cast.releaseTick);
    const stun = events.find((e) => e.type === 'status' && e.status === 'stun' && e.source === cast.unit);
    if (stun?.type !== 'status') throw new Error('Gandalf should stun');
    const out: StunState = { age: 0, left: 0 };
    expect(fx.stunInto(out, stun.target, stun.tick + 3)).toBe(true);
    expect(out.age).toBeCloseTo(3 / T, 10);
    expect(fx.stunInto(out, stun.target, stun.tick - 1)).toBe(false);
  });

  it('keeps a ring in the stat’s colour under a unit while a buff lasts', () => {
    const { p, fx } = fight('tanks', 'mixed', 1);
    const cast = toCast(p, fx, 'Horn of Gondor');
    const events = stepTo(p, fx, cast.releaseTick);
    const buffs = events.filter((e) => e.type === 'status' && e.status === 'buff' && e.source === cast.unit);
    expect(buffs.length).toBeGreaterThan(0);
    for (const b of buffs) {
      if (b.type !== 'status') continue;
      expect(fx.statusRings.some((r) => r.unit === b.target && r.kind === 'buff' && r.end === b.expiresTick)).toBe(true);
    }
    // Armour and Magic Resist start together: one ring, in the colour of the first.
    const first = buffs[0]!;
    if (first.type !== 'status' || first.stat === null) throw new Error('Horn of Gondor should buff a stat');
    const rings = fx.statusRings.filter((r) => r.unit === first.target && r.kind === 'buff');
    expect(rings).toHaveLength(1);
    expect(rings[0]!.colour).toBe(EFFECTS.buff.colours[first.stat]);
  });

  it('keeps a ring under a slowed unit while the slow lasts', () => {
    const { p, fx } = fight('full', 'traits', 5);
    const cast = toCast(p, fx, 'Warg bite');
    const events = stepTo(p, fx, cast.releaseTick);
    const slow = events.find((e) => e.type === 'status' && e.status === 'slow' && e.source === cast.unit);
    if (slow?.type !== 'status') throw new Error('Sharku should slow');
    expect(fx.statusRings).toContainEqual(expect.objectContaining({ unit: slow.target, kind: 'slow', start: slow.tick, end: slow.expiresTick }));
  });

  it('ends every status mark of a unit as it dies: buff, slow and reduction rings', () => {
    // Sam dies on 186 under Merry's reduction, and Háma on 132 with a buff's ring under him (tanks against traits, seed 1).
    const { p, fx } = fight('tanks', 'traits', 1);
    const shrink = AURA_LOOKS.out * T;
    const aura: AuraState = { strength: 0, landed: 0, age: 0, spread: 0, ending: 0 };
    const cut: StatusRing[] = [];
    while (!p.combat.isOver()) {
      const events = p.step();
      fx.update();
      for (const e of events) {
        if (e.type !== 'death') continue;
        for (const r of fx.statusRings) {
          if (r.unit !== e.unit) continue;
          expect(r.end).toBeLessThanOrEqual(e.tick + shrink);
          // Still there as the unit dies, then shrinking away as it would at its end.
          if (r.start < e.tick) expect(auraInto(aura, r, e.tick)).toBe(true);
          expect(auraInto(aura, r, e.tick + shrink)).toBe(false);
          cut.push(r);
        }
      }
      // Nothing new comes for a dead unit either.
      for (const r of fx.statusRings) {
        const { death } = p.history(r.unit);
        if (death !== null) expect(r.end).toBeLessThanOrEqual(death + shrink);
      }
    }
    const sam = p.combat.state.units.findIndex((u) => u.unitId === 'sam' && u.team === 'A');
    const hama = p.combat.state.units.findIndex((u) => u.unitId === 'hama' && u.team === 'A');
    expect([p.history(sam).death, p.history(hama).death]).toEqual([186, 132]);
    expect(cut).toContainEqual(expect.objectContaining({ unit: sam, kind: 'reduce', end: 186 + shrink }));
    expect(cut).toContainEqual(expect.objectContaining({ unit: hama, kind: 'buff', end: 132 + shrink }));
  });

  it('puts an aegis round each unit an ability shields until its shield expires, dropped on by a column of light', () => {
    // Galadriel's Light of the Eldar shields all her allies, none of whom has a shield then (random boards, seed 7).
    const { p, fx } = fight('random', 'random', 7);
    const cast = toCast(p, fx, 'Light of the Eldar');
    const events = stepTo(p, fx, cast.releaseTick);
    const shields = events.filter((e) => e.type === 'shield' && e.source === cast.unit);
    expect(shields.length).toBeGreaterThan(0);
    for (const s of shields) {
      if (s.type !== 'shield') continue;
      expect(fx.shields.aegises).toContainEqual(expect.objectContaining({ unit: s.target, start: s.tick, end: s.expiresTick, pop: s.tick, broke: false }));
      expect(fx.shields.landings).toContainEqual(expect.objectContaining({ unit: s.target, start: s.tick }));
    }
    const aegis = fx.shields.aegises[0]!;
    const state = { size: 0, strength: 0, crack: 0, left: 0 };
    expect(fx.shields.aegisInto(state, aegis, aegis.pop + 1).size).toBeLessThan(1);
    expect(fx.shields.aegisInto(state, aegis, aegis.pop + SHIELD_LOOKS.shell.grow * T).size).toBe(1);
    expect(state.left).toBe(1);
  });
});

describe('deaths and frames', () => {
  it('breaks a dead unit into shards where it would start to sink, over the look’s time', () => {
    const { p, fx } = fight('duel', 'duel', 1);
    let death: CombatEvent | undefined;
    while (death === undefined) {
      death = p.step().find((e) => e.type === 'death');
      fx.update();
    }
    const unit = (death as { unit: number }).unit;
    expect(fx.shardsShare(unit, 0.2, death.tick)).toBeLessThan(0);
    expect(fx.shardsShare(unit, 0.2, death.tick + 0.2 * T)).toBe(0);
    expect(fx.shardsShare(unit, 0.2, death.tick + (0.2 + EFFECTS.shards.seconds) * T)).toBeCloseTo(1, 10);
    const living = p.combat.state.units.findIndex((u) => u.alive);
    expect(fx.shardsShare(living, 0.2, death.tick + 10)).toBeLessThan(0);
  });

  it('lets a unit that dies on the last tick finish a half-second death clip and its shards before the afterglow ends', () => {
    const { p, fx } = fight('duel', 'duel', 1);
    p.playing = true;
    while (!p.combat.isOver()) p.advance(1);
    p.advance(10);
    // The fight ends with its last death (sim-spec 13).
    const last = p.combat.events.findLast((e) => e.type === 'death');
    if (last?.type !== 'death') throw new Error('A Sam should die.');
    expect(last.tick).toBe(p.combat.tick);
    // A death clip lasts at most 0.5 s, and the unit breaks up halfway through it: the shards are gone within the
    // second of afterglow the viewer runs after the fight, at the display time it ends on.
    expect(p.time).toBeCloseTo(last.tick + T, 6);
    expect(fx.shardsShare(last.unit, 0.25)).toBeGreaterThanOrEqual(1);
  });

  it('keeps the same lists from frame to frame between ticks, so a frame allocates nothing', () => {
    const { p, fx } = fight('full', 'traits', 1);
    p.playing = true;
    p.advance(8);
    fx.update();
    const lists = [fx.marks, fx.missiles, fx.hits, fx.bursts, fx.rings, fx.glows, fx.statusRings, fx.shields.aegises];
    const lengths = lists.map((l) => l.length);
    expect(lengths.some((n) => n > 0)).toBe(true);
    // A frame between ticks: nothing new, nothing over.
    const tick = p.combat.tick;
    p.time = tick + 0.01;
    p.advance(0.1 / T);
    expect(p.combat.tick).toBe(tick);
    fx.update();
    [fx.marks, fx.missiles, fx.hits, fx.bursts, fx.rings, fx.glows, fx.statusRings, fx.shields.aegises].forEach((list, i) => expect(list).toBe(lists[i]));
    lists.forEach((list, i) => expect(list.length).toBe(lengths[i]));
    // Later, effects that have ended are gone, from the same lists.
    p.advance(2);
    fx.update();
    expect(fx.hits).toBe(lists[2]);
    expect(fx.hits.every((h) => h.end > p.time)).toBe(true);
  });
});

describe('Gifts', () => {
  const ringState = (): GiftRingState => ({ size: 0, strength: 0 });
  const sweepState = (): SweepState => ({ head: 0, dir: 1, speed: 0, strength: 0 });
  const columnState = (): ColumnState => ({ bottom: 0, width: 1, strength: 0, landing: -1 });
  const seconds = (s: number): number => s * T;

  /** A fight with Gifts on both sides: stat Gifts of two tiers, a mana Gift, Light of Valinor and the Horn, and the three with no mark. */
  function giftFight(gifts: { A: GiftId[]; B: GiftId[] } = GIFTED): { p: Playback; fx: Effects; events: GiftEvent[] } {
    const p = new Playback(createCombat({ seed: 1, stage: 2, teams: fightBoards('full', 'traits', 1), gifts }));
    p.playing = false;
    const events = p.combat.events.filter((e): e is GiftEvent => e.type === 'gift');
    return { p, fx: new Effects(p), events };
  }
  const GIFTED: { A: GiftId[]; B: GiftId[] } = {
    A: ['beorns-honey', 'shield-wall', 'gandalfs-fireworks', 'light-of-valinor'],
    B: ['high-ground', 'wisdom-of-the-istari', 'horn-of-helm', 'hands-of-the-king', 'last-alliance', 'fellowship'],
  };

  it('sweeps each team’s half once, in the highest tier’s colour among its stat Gifts, over 0.6 s', () => {
    const { fx } = giftFight();
    expect(fx.giftSweeps.map((s) => [s.team, s.colour, s.start, s.end])).toEqual([
      ['A', GIFT_FX.tiers.silver, 0, seconds(GIFT_FX.sweep.seconds)],
      ['B', GIFT_FX.tiers.mithril, 0, seconds(GIFT_FX.sweep.seconds)],
    ]);
  });

  it('sweeps left to right on screen, whichever side is near, lighting each hex as its head passes', () => {
    const { fx } = giftFight();
    const sweep = fx.giftSweeps[0]!;
    // Team A near: +x is right on screen. Team B near: the fight is turned half round, so −x is.
    const early = fx.sweepInto(sweepState(), sweep, 'A', 3).head;
    const late = fx.sweepInto(sweepState(), sweep, 'A', 12).head;
    expect(late).toBeGreaterThan(early);
    expect(fx.sweepInto(sweepState(), sweep, 'B', 12).head).toBeCloseTo(-late, 6);
    // It starts off the board's left and ends off its right.
    expect(sweepHead(0, 'A')).toBeLessThan(-BOARD_EXTENT.x);
    expect(sweepHead(1, 'A') - GIFT_FX.sweep.band).toBeGreaterThan(BOARD_EXTENT.x);
    expect(sweepShareAt(-3, 'A')).toBeLessThan(sweepShareAt(3, 'A'));
    expect(sweepShareAt(-3, 'B')).toBeGreaterThan(sweepShareAt(3, 'B'));
    // A hex ahead of the head is dark; one just behind it lit; one far behind it dark again.
    const state = fx.sweepInto(sweepState(), sweep, 'A', 9);
    expect(sweepLight(state, state.head + 0.5)).toBe(0);
    expect(sweepLight(state, state.head - 0.6)).toBeGreaterThan(0.5);
    expect(sweepLight(state, state.head - 8)).toBe(0);
    // Gone once it has crossed.
    expect(fx.sweepInto(sweepState(), sweep, 'A', seconds(GIFT_FX.sweep.seconds)).strength).toBe(0);
    // The team's half: its own four rows, team A's nearest the camera (+z), team B's beyond the middle.
    expect(TEAM_HALVES.A.hexes).toHaveLength(28);
    expect(TEAM_HALVES.A.hexes.every((h) => h.z > 0)).toBe(true);
    expect(TEAM_HALVES.B.hexes.every((h) => h.z < 0)).toBe(true);
  });

  it('rings the feet of each unit its stat Gifts list, once, in the highest tier among those that list it', () => {
    const { fx, events } = giftFight();
    const stat = events.filter((e) => GIFTS[e.gift].combat?.stats !== undefined);
    const expected = new Map<number, number>();
    const rank = { silver: 0, gold: 1, mithril: 2 } as const;
    const tiers = new Map<number, GiftTier>();
    for (const e of stat) {
      for (const unit of e.units) {
        const tier = GIFTS[e.gift].tier;
        if (!tiers.has(unit) || rank[tier] > rank[tiers.get(unit)!]) tiers.set(unit, tier);
      }
    }
    for (const [unit, tier] of tiers) expected.set(unit, GIFT_FX.tiers[tier]);
    // High Ground lists team B's back row and Wisdom of the Istari every unit: both mithril where they meet.
    expect(stat.map((e) => e.gift)).toEqual(['beorns-honey', 'shield-wall', 'high-ground', 'wisdom-of-the-istari']);
    expect(new Map(fx.giftRings.map((r) => [r.unit, r.colour]))).toEqual(expected);
    expect(fx.giftRings).toHaveLength(expected.size);
    expect(fx.giftRings.filter((r) => r.team === 'B').every((r) => r.colour === GIFT_FX.tiers.mithril)).toBe(true);
  });

  it('swells each ring in and fades it over 0.8 s from when the sweep passes its unit, or at once under reduced motion', () => {
    const { p, fx } = giftFight();
    const rings = fx.giftRings.filter((r) => r.team === 'A');
    const left = rings.reduce((a, b) => (b.x < a.x ? b : a));
    const right = rings.reduce((a, b) => (b.x > a.x ? b : a));
    const arrives = (x: number): number => sweepShareAt(x, 'A') * seconds(GIFT_FX.sweep.seconds);
    // The leftmost lights first.
    expect(arrives(left.x)).toBeLessThan(arrives(right.x));
    expect(fx.giftRingInto(ringState(), right, 'A', arrives(right.x) - 0.5).strength).toBe(0);
    const at = (s: number): GiftRingState => fx.giftRingInto(ringState(), right, 'A', arrives(right.x) + seconds(s));
    expect(at(0.02).size).toBeLessThan(at(0.2).size);
    expect(at(0.2).size).toBeLessThanOrEqual(GIFT_FX.ring.to);
    expect(at(0.2).strength).toBeGreaterThan(0.8);
    expect(at(0.6).strength).toBeLessThan(at(0.3).strength);
    expect(at(GIFT_FX.ring.seconds).strength).toBe(0);
    // It is in its list until it has faded, and gone after.
    expect(right.end).toBeGreaterThanOrEqual(arrives(right.x) + seconds(GIFT_FX.ring.seconds));
    // Reduced motion: no sweep, and the rings come at once, all together.
    fx.still = true;
    expect(fx.giftRingInto(ringState(), right, 'A', seconds(0.2)).strength).toBeGreaterThan(0.8);
    expect(fx.giftRingInto(ringState(), left, 'A', seconds(0.2)).strength).toBeCloseTo(fx.giftRingInto(ringState(), right, 'A', seconds(0.2)).strength, 6);
    expect(fx.giftRingInto(ringState(), right, 'A', seconds(GIFT_FX.ring.seconds)).strength).toBe(0);
    p.time = 1;
    expect(fx.sweepInto(sweepState(), fx.giftSweeps[0]!, 'A').strength).toBe(0);
  });

  it('sets off fireworks over each unit a mana Gift lists, in its tier colour, and none under reduced motion', () => {
    const { fx, events } = giftFight();
    const mana = events.filter((e) => GIFTS[e.gift].combat?.startMana !== undefined);
    expect(mana.map((e) => e.gift)).toEqual(['gandalfs-fireworks', 'wisdom-of-the-istari']);
    expect(fx.giftSparks.map((s) => [s.unit, s.colour])).toEqual(mana.flatMap((e) => e.units.map((u) => [u, GIFT_FX.tiers[GIFTS[e.gift].tier]])));
    const sparks = fx.giftSparks[0]!;
    expect(sparks.end - sparks.start).toBeCloseTo(seconds(GIFT_FX.mana.seconds), 6);
    expect(fx.giftSparksAge(sparks, 6)).toBeCloseTo(0.2, 6);
    expect(fx.giftSparksAge(sparks, sparks.end)).toBe(-1);
    fx.still = true;
    expect(fx.giftSparksAge(sparks, 6)).toBe(-1);
  });

  it('drops a column of gold onto each unit Light of Valinor lists, fading over 0.6 s, and none under reduced motion', () => {
    const { fx, events } = giftFight();
    const light = events.find((e) => e.gift === 'light-of-valinor')!;
    expect(light.team).toBe('A');
    expect(fx.giftColumns.map((c) => c.unit)).toEqual(light.units);
    const column = fx.giftColumns[0]!;
    expect(column.end - column.start).toBeCloseTo(seconds(GIFT_FX.column.seconds), 6);
    const { drop, height } = GIFT_FX.column;
    const at = (s: number): ColumnState => fx.columnInto(columnState(), column, seconds(s));
    // Its foot falls from the top to the ground, then it lands, thins and fades.
    expect(at(0.01).bottom).toBeGreaterThan(at(drop * 0.8).bottom);
    expect(at(0.01).bottom).toBeLessThanOrEqual(height);
    expect(at(drop).bottom).toBeCloseTo(0, 6);
    expect(at(drop * 0.5).landing).toBe(-1);
    expect(at(drop).landing).toBeCloseTo(1, 6);
    expect(at(0.5).width).toBeLessThan(at(drop).width);
    expect(at(0.5).strength).toBeLessThan(at(drop).strength);
    expect(at(GIFT_FX.column.seconds).strength).toBe(0);
    fx.still = true;
    expect(at(drop).strength).toBe(0);
  });

  it('rolls three mithril rings from the middle of the Horn team’s back edge across the enemy half, a moment apart, and none under reduced motion', () => {
    const { fx } = giftFight();
    const { horn } = GIFT_FX;
    expect(fx.hornRings.map((r) => [r.team, r.start, r.end])).toEqual(
      [0, 1, 2].map((i) => ['B', seconds(i * horn.gap), seconds(i * horn.gap) + seconds(horn.seconds)]),
    );
    // Team B's back edge is the far edge of the board, past its own back row.
    const ring = fx.hornRings[0]!;
    expect(ring.z).toBeCloseTo(-BOARD_EXTENT.z, 6);
    expect(Math.abs(ring.x)).toBeLessThan(1);
    expect({ x: ring.x, z: ring.z }).toEqual(TEAM_HALVES.B.backCentre);
    // It rolls past every hex of team A's half.
    for (const h of TEAM_HALVES.A.hexes) expect(Math.hypot(h.x - ring.x, h.z - ring.z)).toBeLessThan(ring.to);
    const at = (s: number): GiftRingState => fx.hornRingInto(ringState(), ring, seconds(s));
    expect(at(0.2).size).toBeLessThan(at(0.6).size);
    expect(at(0.2).strength).toBeGreaterThan(at(0.9).strength);
    expect(at(horn.seconds).strength).toBe(0);
    // In the Horn team's own perspective: team A's rolls from the near edge.
    const { fx: mirrored } = giftFight({ A: ['horn-of-helm'], B: [] });
    expect(mirrored.hornRings[0]!.z).toBeCloseTo(BOARD_EXTENT.z, 6);
    expect(mirrored.hornRings[0]!.x).toBeCloseTo(-ring.x, 6);
    fx.still = true;
    expect(at(0.2).strength).toBe(0);
  });

  it('shows nothing for Hands of the King, The Last Alliance and The Fellowship', () => {
    const { fx } = giftFight({ A: ['hands-of-the-king', 'last-alliance', 'fellowship'], B: ['hands-of-the-king'] });
    for (const list of [fx.giftSweeps, fx.giftRings, fx.giftSparks, fx.giftColumns, fx.hornRings]) expect(list).toHaveLength(0);
  });

  it('plays each Gift in its turn of the lead-in, its own sweep and rings, a turn after its side’s one before', () => {
    const p = new Playback(createCombat({ seed: 1, stage: 2, teams: fightBoards('full', 'traits', 1), gifts: GIFTED }), FIGHT_OPENING);
    const fx = new Effects(p);
    const events = p.combat.events.filter((e): e is GiftEvent => e.type === 'gift');
    const slots = { A: 0, B: 0 };
    const turns = events.map((e) => ({ e, start: p.opening.giftTick(slots[e.team]++) }));
    // Every turn comes in the lead-in, after the still board, and the last ends at tick 0.
    expect(Math.min(...turns.map((t) => t.start))).toBe(-p.opening.leadTicks + seconds(FIGHT_OPENING.still));
    expect(Math.max(...turns.map((t) => t.start))).toBe(-seconds(FIGHT_OPENING.turn));
    const stat = turns.filter((t) => GIFTS[t.e.gift].combat?.stats !== undefined);
    expect(fx.giftSweeps.map((s) => [s.team, s.start, s.colour])).toEqual(stat.map((t) => [t.e.team, t.start, GIFT_FX.tiers[GIFTS[t.e.gift].tier]]));
    for (const t of stat) for (const unit of t.e.units) expect(fx.giftRings.some((r) => r.unit === unit && r.start === t.start)).toBe(true);
    const valinor = turns.find((t) => t.e.gift === 'light-of-valinor')!;
    expect(fx.giftColumns.every((c) => c.start === valinor.start)).toBe(true);
    const horn = turns.find((t) => t.e.gift === 'horn-of-helm')!;
    expect(fx.hornRings[0]!.start).toBe(horn.start);
    const mana = turns.filter((t) => GIFTS[t.e.gift].combat?.startMana !== undefined).map((t) => t.start);
    expect(new Set(fx.giftSparks.map((s) => s.start))).toEqual(new Set(mana));
  });

  it('drops each Gift’s effects once they are over, keeping the same lists', () => {
    const { p, fx } = giftFight();
    const lists = [fx.giftSweeps, fx.giftRings, fx.giftSparks, fx.giftColumns, fx.hornRings];
    expect(lists.every((l) => l.length > 0)).toBe(true);
    stepTo(p, fx, seconds(3));
    lists.forEach((list, i) => expect([fx.giftSweeps, fx.giftRings, fx.giftSparks, fx.giftColumns, fx.hornRings][i]).toBe(list));
    expect(lists.every((l) => l.length === 0)).toBe(true);
  });
});

describe('slice A1 marks', () => {
  // Team A's Rohirrim against the traits preset, seed 9: Sam (0), Háma (1), Merry (2), Théoden (3),
  // Aragorn (4), Éomer (5) and Legolas (6) against Khamûl (7), Éomer (8), Sharku (9), the Ringwraith
  // (10), Merry (11), Grishnákh (12), Gandalf (13), Sauron (14) and Saruman (15).
  const rohirrim = () => fight('rohirrim', 'traits', 9);
  // The same with Radagast (15) for Saruman, now Isengard, so team B has two Istari.
  const istari = () => {
    const B = PRESETS.traits.map((p) => (p.unitId === 'saruman' ? { ...p, unitId: 'radagast' as const } : p));
    const p = new Playback(createCombat({ seed: 9, stage: 2, teams: { A: PRESETS.rohirrim, B } }));
    p.playing = false;
    return { p, fx: new Effects(p) };
  };

  it('leaves a ribbon in the Rider trait’s colour behind a flank charge, from its setting off until it fades after it arrives', () => {
    const { p, fx } = rohirrim();
    stepTo(p, fx, 60);
    const charge = p.combat.events.find((e) => e.type === 'dash' && e.kind === 'flank' && e.unit === 3);
    expect(charge).toMatchObject({ tick: 60, departTick: 60, arriveTick: 75 });
    expect(p.combat.state.units[3]).toMatchObject({ unitId: 'theoden', team: 'A' });
    const ribbon = fx.ribbons.find((r) => r.unit === 3)!;
    expect(ribbon).toMatchObject({ start: 60, arrive: 75, colour: EFFECTS.flank.colour });
    expect(ribbon.end).toBeCloseTo(75 + EFFECTS.ribbon.fade * T, 9);
    // One for each of the five Riders' charges, on both sides.
    expect(fx.ribbons.filter((r) => r.colour === EFFECTS.flank.colour).map((r) => r.unit)).toEqual([7, 8, 9, 3, 5]);
    stepTo(p, fx, 70);
    expect(fx.ribbonStrength(ribbon)).toBe(1);
    stepTo(p, fx, 75);
    expect(fx.ribbonStrength(ribbon, 75 + (EFFECTS.ribbon.fade * T) / 2)).toBeCloseTo(0.5, 9);
    // Its bonus damage lands on arrival, as a hit with an impact's sparks at Grishnákh (12).
    expect(p.combat.events.find((e) => e.type === 'damage' && e.kind === 'trait' && e.source === 3)).toMatchObject({ tick: 75, target: 12 });
    expect(fx.hits.some((h) => h.start === 75 && h.target === 12 && h.source === 3)).toBe(true);
    expect(fx.bursts.some((b) => b.start === 75 && b.unit === 12 && b.colour === EFFECTS.sparks.physical)).toBe(true);
    stepTo(p, fx, 75 + EFFECTS.ribbon.fade * T + 1);
    expect(fx.ribbons).not.toContain(ribbon);
  });

  it('marks the prey from its prey event until it dies, then moves the mark to the new prey', () => {
    const { p, fx } = rohirrim();
    stepTo(p, fx, 1);
    // Team B's Nazgûl hunt Aragorn (4) from tick 0, Théoden (3) once Aragorn dies, on 247, and Éomer (5) once
    // Théoden dies, on 316.
    expect(p.combat.events.filter((e) => e.type === 'prey')).toEqual([{ type: 'prey', tick: 0, team: 'B', unit: 4 }]);
    expect(fx.preyHunter(4)).toBe('B');
    expect(fx.preyHunter(3)).toBeNull();
    // Nobody hunts team B's units: team A has no Nazgûl.
    for (let unit = 7; unit < 16; unit++) expect(fx.preyHunter(unit)).toBeNull();
    stepTo(p, fx, 246);
    expect(fx.preyHunter(4)).toBe('B');
    stepTo(p, fx, 247);
    expect(p.combat.events.filter((e) => e.type === 'prey').at(-1)).toEqual({ type: 'prey', tick: 247, team: 'B', unit: 3 });
    expect(fx.preyHunter(4)).toBeNull();
    expect(fx.preyHunter(3)).toBe('B');
    expect(fx.preys.map((m) => m.unit)).toEqual([3]);
    stepTo(p, fx, 316);
    expect(p.combat.events.filter((e) => e.type === 'prey').at(-1)).toEqual({ type: 'prey', tick: 316, team: 'B', unit: 5 });
    expect(fx.preyHunter(3)).toBeNull();
    expect(fx.preys.map((m) => m.unit)).toEqual([5]);
    // Until Éomer dies with the fight's end.
    stepTo(p, fx, 394);
    expect(fx.preyHunter(5)).toBeNull();
    expect(fx.preys).toEqual([]);
  });

  it('grows the prey’s ring on the ground in from its prey event, pinging out from it, with no ping under reduced motion', () => {
    const { p, fx } = rohirrim();
    stepTo(p, fx, 1);
    const mark = fx.preys[0]!;
    const ring = { grow: 0, pulse: 0 };
    expect(fx.preyRingInto(ring, mark, 0)).toBe(true);
    expect(ring).toEqual({ grow: 0, pulse: 0 });
    const grown = EFFECTS.prey.grow * TICKS_PER_SECOND;
    fx.preyRingInto(ring, mark, grown / 2);
    expect(ring.grow).toBeGreaterThan(0);
    expect(ring.grow).toBeLessThan(1);
    fx.preyRingInto(ring, mark, grown);
    expect(ring.grow).toBeCloseTo(1);
    // A ping runs out `pulse` times a second, starting again each time.
    const ping = TICKS_PER_SECOND / EFFECTS.prey.pulse;
    fx.preyRingInto(ring, mark, ping / 4);
    expect(ring.pulse).toBeCloseTo(0.25);
    fx.preyRingInto(ring, mark, ping * 1.5);
    expect(ring.pulse).toBeCloseTo(0.5);
    fx.still = true;
    fx.preyRingInto(ring, mark, ping / 4);
    expect(ring.pulse).toBe(-1);
    fx.still = false;
    // Gone once the prey dies, with the mark.
    stepTo(p, fx, 247);
    expect(fx.preyRingInto(ring, mark, 247)).toBe(false);
  });

  it('flares gold at a Hobbit’s head as it shrugs off a stun, and puts out one of its pips', () => {
    const { p, fx } = rohirrim();
    stepTo(p, fx, 1);
    // Sam (0) and Merry (2) each start with a shrug; Merry dies on 85 without spending his.
    expect(p.combat.state.units[0]).toMatchObject({ unitId: 'sam', shrugs: 1 });
    expect(fx.shrugsLeft(0)).toBe(1);
    expect(fx.shrugsLeft(2)).toBe(1);
    expect(fx.shrugsLeft(1)).toBe(0);
    stepTo(p, fx, 208);
    // On 208 Sam shrugs off Gandalf's stun: no stun, so no stars or `stun` clip; a flare for 0.3 s.
    expect(p.combat.events.filter((e) => e.type === 'shrug')).toEqual([{ type: 'shrug', tick: 208, unit: 0, source: 13, status: 'stun', left: 0 }]);
    expect(p.history(0).stuns).toEqual([]);
    expect(fx.stunInto({ age: 0, left: 0 }, 0)).toBe(false);
    expect(fx.shrugsLeft(0)).toBe(0);
    expect(fx.shrugsLeft(0, 207.5)).toBe(1);
    const flare = fx.shrugFlares.find((f) => f.unit === 0)!;
    expect(flare).toMatchObject({ start: 208 });
    expect(flare.end).toBeCloseTo(208 + EFFECTS.shrug.seconds * T, 9);
    // Reduced motion keeps it, as it shows what happened.
    fx.still = true;
    fx.update();
    expect(fx.shrugFlares).toContain(flare);
    stepTo(p, fx, 208 + EFFECTS.shrug.seconds * T + 1);
    expect(fx.shrugFlares).toEqual([]);
  });

  it('counts the stacks of the tide of battle and growing power from their status events, from the first on', () => {
    const { p, fx } = rohirrim();
    stepTo(p, fx, 84);
    expect(fx.stacks(1, 'rohan')).toBe(0);
    // Háma (1) gains a stack as each unit falls: Merry on 85, Legolas on 121 and so on.
    stepTo(p, fx, 85);
    expect(fx.stacks(1, 'rohan')).toBe(1);
    stepTo(p, fx, 207);
    expect(fx.stacks(1, 'rohan')).toBe(4);
    expect(fx.stacks(1, 'rohan', 150)).toBe(2);
    expect(fx.stacks(1, 'istari')).toBe(0);
    // With Radagast for Saruman, Gandalf (13) gains growing power as an Istari's ability goes off, on 208 and 220.
    const two = istari();
    stepTo(two.p, two.fx, 208);
    expect(two.fx.stacks(13, 'istari', 207)).toBe(0);
    expect(two.fx.stacks(13, 'istari')).toBe(1);
    stepTo(two.p, two.fx, 220);
    expect(two.fx.stacks(13, 'istari')).toBe(2);
    expect(two.fx.stacks(13, 'rohan')).toBe(0);
  });

  it('glows no Istari as reached by the ability whose cast gave it growing power', () => {
    const { p, fx } = istari();
    stepTo(p, fx, 220);
    // Gandalf (13) and Radagast (15) gain growing power on 208 and 220, as Gandalf's and Radagast's
    // abilities go off; only the units those abilities hit glow in their colour.
    const stacked = p.combat.events.filter((e) => e.type === 'status' && e.trait === 'istari' && e.tick <= 220);
    expect(stacked.length).toBeGreaterThan(0);
    for (const e of stacked) {
      if (e.type !== 'status') continue;
      const hit = p.combat.events.some((d) => d.type === 'damage' && d.tick === e.tick && d.source === e.source && d.target === e.target);
      expect(hit).toBe(false);
      expect(fx.glows.filter((g) => g.unit === e.target && g.start === e.tick && g.size === 1.6)).toEqual([]);
    }
  });

  it('counts no other buffs for the rest of the fight as stacks, such as the Archer trait’s', () => {
    const { p, fx } = fight('archers', 'rings', 1);
    stepTo(p, fx, 400);
    expect(p.combat.events.some((e) => e.type === 'status' && e.trait === 'archer')).toBe(true);
    for (let unit = 0; unit < p.combat.state.units.length; unit++) {
      expect(fx.stacks(unit, 'istari')).toBe(0);
      expect(fx.stacks(unit, 'rohan')).toBe(0);
    }
  });
});
