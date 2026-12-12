import { TICKS_PER_SECOND, type AbilityDef, type CastEvent, type CombatEvent } from '@lotr-tactics/sim';
import { clamp01, easeIn, easeOut } from './easing.js';
import type { Own } from './cast-fx.js';
import type { Droppable, Timed } from './effect-types.js';
import { HORN_LOOKS } from './horn-looks.js';
import { HEX_REACH, HEX_SPACING, hexToWorld, ringReach, type Point } from './layout.js';
import type { Playback } from './playback.js';
import { prune } from './timed.js';

const T = TICKS_PER_SECOND;
const ticks = (seconds: number): number => seconds * T;

export interface HornBlast extends Droppable {
  readonly unit: number;
  readonly release: number;
  readonly x: number;
  readonly z: number;
  readonly reach: number;
}

export interface HornCall extends Timed {
  readonly unit: number;
  readonly source: number;
  readonly ally: boolean;
  readonly land: number;
  readonly seed: number;
}

export interface BlastState {
  gather: number;
  out: number;
  radius: number;
  strength: number;
}

export function passesAfter(reach: number, distance: number): number {
  const { seconds, from } = HORN_LOOKS.blast;
  const share = clamp01((distance - from) / Math.max(0.001, reach - from));
  return ticks(seconds) * (1 - Math.cbrt(1 - share));
}

export class Horns {
  still = false;
  readonly blasts: HornBlast[] = [];
  readonly calls: HornCall[] = [];
  private readonly lists: readonly Timed[][] = [this.blasts, this.calls];
  private readonly from: Point = { x: 0, z: 0 };
  private seeds = 0;

  constructor(readonly playback: Playback) {}

  cast(e: CastEvent, ability: AbilityDef | null, caster: Point, own: Own): boolean {
    const rally = e.aims.find((a) => a.select === 'alliesWithin' && a.hexes.length + a.units.length > 0);
    if (rally === undefined || ability === null) return false;
    const centre = rally.centre === null ? caster : hexToWorld(rally.centre);
    const release = rally.units[0]?.landTick ?? rally.hexes[0]!.landTick;
    let reach = 0;
    for (const aim of e.aims) {
      const step = ability.steps[aim.step];
      if (aim.hexes.length > 0) reach = Math.max(reach, ringReach(centre, aim.hexes));
      if (step !== undefined && 'select' in step && (step.select.kind === 'alliesWithin' || step.select.kind === 'enemiesWithin')) reach = Math.max(reach, step.select.radius * HEX_SPACING + HEX_REACH);
    }
    own(this.blasts, { start: e.tick, end: release + ticks(HORN_LOOKS.blast.poolSeconds), unit: e.unit, release, x: centre.x, z: centre.z, reach, dropped: null }, release, release);
    return true;
  }

  event(e: CombatEvent): void {
    if (e.type !== 'status') return;
    const blast = this.blasts.find((b) => b.unit === e.source && b.release === e.tick && b.dropped === null);
    if (blast === undefined) return;
    const ally = this.playback.history(e.target).team === this.playback.history(e.source).team;
    if (ally ? this.calls.some((c) => c.unit === e.target && c.land === e.tick) : e.status !== 'taunt') return;
    const { x, z } = this.playback.positionInto(this.from, e.target, e.tick);
    const start = e.tick + passesAfter(blast.reach, Math.hypot(x - blast.x, z - blast.z));
    const seconds = ally ? HORN_LOOKS.ally.seconds : HORN_LOOKS.chain.seconds;
    this.calls.push({ start, end: start + ticks(seconds), unit: e.target, source: e.source, ally, land: e.tick, seed: this.seeds++ });
  }

  rallied(unit: number, tick: number): boolean {
    return this.calls.some((c) => c.ally && c.unit === unit && c.land === tick);
  }

  prune(time: number, still: boolean): void {
    this.still = still;
    for (let i = 0; i < this.lists.length; i++) prune(this.lists[i]!, time);
  }

  blastInto(out: BlastState, blast: HornBlast, time: number): BlastState {
    const { seconds, from } = HORN_LOOKS.blast;
    const winding = time < blast.release;
    out.gather = winding ? easeIn((time - blast.start) / Math.max(1, blast.release - blast.start)) : 0;
    out.out = (time - blast.release) / ticks(seconds);
    out.radius = from + (blast.reach - from) * easeOut(out.out);
    out.strength = blast.dropped !== null ? 1 - clamp01((time - blast.dropped) / Math.max(1, blast.end - blast.dropped)) : 1;
    return out;
  }
}
