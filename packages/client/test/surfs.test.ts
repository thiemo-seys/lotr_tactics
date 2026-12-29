import { createCombat, type CastAim, type CastEvent, type DashEvent } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { fightFacing, fightPose, type ClipLengths } from '../src/animation.js';
import { fightBoards } from '../src/boards.js';
import { Playback, facing } from '../src/playback.js';
import { SURF_LOOK, surfAt, surfInto, surfSparkInto, type SurfSpark, type SurfState } from '../src/surfs.js';
import { drawsAimLine, looseTick, shoots } from '../src/volley.js';

const LENGTHS: ClipLengths = { idle: 2.4, move: 0.6, attack: 0.9, cast: 1, stun: 0.8, death: 0.4, victory: 0.5 };

function surfing(): { p: Playback; cast: CastEvent; dash: DashEvent } {
  const p = new Playback(createCombat({ seed: 1, stage: 2, teams: fightBoards('tanks', 'archers', 1) }));
  p.playing = false;
  let dash: DashEvent | undefined;
  while (dash === undefined) dash = p.step().find((e): e is DashEvent => e.type === 'dash' && e.kind === 'slide');
  const cast = p.combat.events.find((e): e is CastEvent => e.type === 'cast' && e.unit === dash.unit && e.tick === dash.tick)!;
  while (p.combat.tick < dash.arriveTick + 30 && !p.combat.isOver()) p.step();
  return { p, cast, dash };
}

const aim = (delivery: CastAim['delivery'], select: string, units: number[], hits: number): CastAim =>
  ({ side: 'enemy', select, delivery, units: units.map((unit) => ({ unit, landTick: 130 })), hexes: [], hits, hitGap: 3 }) as unknown as CastAim;

describe('the arrows of a slide (viewer-spec section 5)', () => {
  const cast = { releaseTick: 100 } as CastEvent;

  it('leave one entry after another, where a volley at one unit leaves hit after hit', () => {
    const slide = aim('slide', 'nearSlide', [4, 5, 4], 1);
    expect([0, 1, 2].map((k) => looseTick(cast, slide, k, 0))).toEqual([100, 100 + 3, 100 + 2 * 3]);
    const volley = aim('projectile', 'target', [4], 3);
    expect([0, 1, 2].map((k) => looseTick(cast, volley, 0, k))).toEqual([100, 100 + 3, 100 + 2 * 3]);
    expect([shoots(slide), shoots(volley), shoots(aim('strike', 'target', [4], 1))]).toEqual([true, true, false]);
  });

  it('draw one aim line to each unit, however many arrows it takes', () => {
    const slide = aim('slide', 'nearSlide', [4, 5, 4], 1);
    expect([0, 1, 2].map((k) => drawsAimLine(slide, k))).toEqual([true, true, false]);
  });
});

describe('Legolas’s slide (viewer-spec section 5)', () => {
  it('puts a shield under him from just before he sets off until it has settled away', () => {
    const { p, dash } = surfing();
    const steps = p.history(dash.unit).steps;
    const { appear, settle } = SURF_LOOK;
    expect(surfAt(steps, dash.departTick - appear - 1)).toBeNull();
    expect(surfAt(steps, dash.arriveTick + settle)).toBeNull();
    const step = surfAt(steps, dash.departTick)!;
    expect(step).toMatchObject({ slide: true, tick: dash.departTick, endTick: dash.arriveTick });
    const at = (time: number): SurfState => surfInto({ size: 0, tilt: 0 }, step, time);
    expect(at(dash.departTick - appear).size).toBe(0);
    expect(at(dash.departTick)).toEqual({ size: 1, tilt: 0 });
    expect(at(dash.departTick + appear)).toEqual({ size: 1, tilt: SURF_LOOK.tilt });
    expect(at(dash.arriveTick + settle)).toEqual({ size: 0, tilt: 0 });
  });

  it('throws sparks along his path only once he has passed', () => {
    const { p, dash } = surfing();
    const step = surfAt(p.history(dash.unit).steps, dash.departTick)!;
    const out: SurfSpark = { along: 0, aside: 0, height: 0, size: 0 };
    for (let time = dash.departTick; time < dash.arriveTick; time++) {
      const passed = (time - dash.departTick) / (dash.arriveTick - dash.departTick);
      for (let k = 0; k < SURF_LOOK.sparks; k++) if (surfSparkInto(out, step, k, time)) expect(out.along).toBeLessThanOrEqual(passed);
    }
    expect(surfSparkInto(out, step, 0, dash.arriveTick + SURF_LOOK.life + 1)).toBe(false);
  });

  it('plays his cast through the slide, not his walk, and faces his target rather than the way he slides', () => {
    const { p, cast, dash } = surfing();
    const half = (dash.departTick + dash.arriveTick) / 2;
    const shown = fightPose(p, dash.unit, LENGTHS, { time: half });
    expect(shown.clip).toBe('cast');
    p.time = half;
    const target = cast.aims[0]!.units[0]!.unit;
    const turned = fightFacing(p, dash.unit, target)!;
    const towards = facing(p.position(dash.unit), p.position(target))!;
    const way = facing(p.position(dash.unit, dash.departTick), p.position(dash.unit, dash.arriveTick))!;
    expect(Math.cos(towards - way)).toBeLessThan(0.5);
    expect(Math.cos(turned - towards)).toBeGreaterThan(0.95);
  });
});
