// Horns in a fight (docs/viewer-spec.md section 5, Horns): a cast that rallies the allies round its
// caster, as a blast bursting from the caster out over the hexes it reaches, a column of light on each
// ally as the blast reaches it, and a chain of light to each enemy it taunts. Effects (effects.ts)
// keeps one and passes it each cast as it reads it, its marks owned by the cast so a caster's death or
// an interrupt ends them, and draws no wave or shockwave of its own for a horn. fx-horns.ts draws it.
// Each mark is a function of display time, and on frames between ticks this allocates nothing. No
// Three.js and no DOM, so it can be tested.

import { TICKS_PER_SECOND, type AbilityDef, type CastEvent, type StatusEvent } from '@lotr-tactics/sim';
import { clamp01, easeIn, easeOut } from './easing.js';
import type { Droppable, Timed } from './effect-types.js';
import { HORN_LOOKS } from './horn-looks.js';
import { HEX_REACH, HEX_SPACING, hexToWorld, ringReach, type Point } from './layout.js';
import type { Playback } from './playback.js';
import { prune } from './timed.js';

const T = TICKS_PER_SECOND;
const ticks = (seconds: number): number => seconds * T;

/** A horn's blast: the glow and light gathering at the caster's hand through the wind-up, then the dome, rays, rings, dust and pool. */
export interface HornBlast extends Droppable {
  /** The caster. */
  readonly unit: number;
  /** When it sounds: its rally's landing. */
  readonly release: number;
  /** Where it bursts from, and how far it reaches. */
  readonly x: number;
  readonly z: number;
  readonly reach: number;
}

/** What a horn does to a unit as its blast reaches it: an ally's column of light, or a taunted enemy's chain. */
export interface HornCall extends Timed {
  /** The unit reached, and the horn's caster. */
  readonly unit: number;
  readonly source: number;
  readonly ally: boolean;
  /** Its landing in the fight, which the blast's reaching it follows by as long as it takes to get there. */
  readonly land: number;
  readonly seed: number;
}

/** A horn's blast at a moment (`blastInto`). */
export interface BlastState {
  /** How strong its glow and light at the hand are, gathering through the wind-up, from 0 to 1. */
  gather: number;
  /** How far its dome has gone, from 0 as it sounds to 1 at its reach; below 0 before. */
  out: number;
  /** How far across its dome is, from HORN_LOOKS.blast.from to its reach. */
  radius: number;
  /** How strong it is, 1 as it sounds and fading as it goes; dropping to 0 with an interrupt. */
  strength: number;
}

/** Adds an effect of a cast to its list, owned by the cast, as effects.ts's Own. */
type Own = <E extends Timed>(list: E[], effect: E, needs: number, comes: number) => void;

/** How many ticks after it sounds a blast `reach` across gets `distance` from its centre: its edge, from HORN_LOOKS.blast.from, eases out. */
export function passesAfter(reach: number, distance: number): number {
  const { seconds, from } = HORN_LOOKS.blast;
  const share = clamp01((distance - from) / Math.max(0.001, reach - from));
  // The inverse of easeOut, 1 − (1 − x)³.
  return ticks(seconds) * (1 - Math.cbrt(1 - share));
}

export class Horns {
  /** Reduced motion: no dome, rays, dust, embers or chain's flight; the glow, lights, pool, rings and columns stay. */
  still = false;
  readonly blasts: HornBlast[] = [];
  readonly calls: HornCall[] = [];
  private readonly lists: readonly Timed[][] = [this.blasts, this.calls];
  private readonly from: Point = { x: 0, z: 0 };
  private seeds = 0;

  constructor(readonly playback: Playback) {}

  /**
   * A cast of `ability` from `caster`: if it rallies the allies round its caster, its blast, needing
   * the caster alive until it sounds. Whether it is a horn, so Effects draws no wave or shockwave of
   * its own for it.
   */
  cast(e: CastEvent, ability: AbilityDef | null, caster: Point, own: Own): boolean {
    const rally = e.aims.find((a) => a.select === 'alliesWithin' && a.hexes.length + a.units.length > 0);
    if (rally === undefined || ability === null) return false;
    const centre = rally.centre === null ? caster : hexToWorld(rally.centre);
    const release = rally.units[0]?.landTick ?? rally.hexes[0]!.landTick;
    // Out over the hexes round the caster that its rally, or a taunt round it, reaches.
    let reach = 0;
    for (const aim of e.aims) {
      const step = ability.steps[aim.step];
      if (aim.hexes.length > 0) reach = Math.max(reach, ringReach(centre, aim.hexes));
      if (step !== undefined && 'select' in step && (step.select.kind === 'alliesWithin' || step.select.kind === 'enemiesWithin')) reach = Math.max(reach, step.select.radius * HEX_SPACING + HEX_REACH);
    }
    own(this.blasts, { start: e.tick, end: release + ticks(HORN_LOOKS.blast.poolSeconds), unit: e.unit, release, x: centre.x, z: centre.z, reach, dropped: null }, release, release);
    return true;
  }

  /**
   * A `status` event: as a horn sounds, what it does to each unit it reaches, a column of light on an
   * ally its rally reaches, once however many statuses it gives, or a chain to an enemy it taunts,
   * each from when its blast gets there. Its aims are hexes, so its events say whom it reached.
   */
  status(e: StatusEvent): void {
    const blast = this.blasts.find((b) => b.unit === e.source && b.release === e.tick && b.dropped === null);
    if (blast === undefined) return;
    const ally = this.playback.history(e.target).team === this.playback.history(e.source).team;
    if (ally ? this.calls.some((c) => c.unit === e.target && c.land === e.tick) : e.status !== 'taunt') return;
    const { x, z } = this.playback.positionInto(this.from, e.target, e.tick);
    const start = e.tick + passesAfter(blast.reach, Math.hypot(x - blast.x, z - blast.z));
    const seconds = ally ? HORN_LOOKS.ally.seconds : HORN_LOOKS.chain.seconds;
    this.calls.push({ start, end: start + ticks(seconds), unit: e.target, source: e.source, ally, land: e.tick, seed: this.seeds++ });
  }

  /** Whether a horn calls `unit` as an ally on `tick`, so its landing needs no glow of its own. */
  rallied(unit: number, tick: number): boolean {
    return this.calls.some((c) => c.ally && c.unit === unit && c.land === tick);
  }

  /** Drops the marks that have ended by `time`. */
  prune(time: number, still: boolean): void {
    this.still = still;
    for (let i = 0; i < this.lists.length; i++) prune(this.lists[i]!, time);
  }

  /** A blast at `time`, into `out`. */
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
