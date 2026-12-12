// Signature strikes in a fight (docs/viewer-spec.md section 5, Signature strikes): a cast whose blow
// lands on the hexes round its caster or on an area, as its hexes heating through the wind-up,
// flashing white-hot as each lands and cooling to glowing cracks, and a blow: grit lifting round the
// caster, a trail of fire swept round it through the angle its hexes take up, a burning shockwave
// across the ground with dust and rock, and the cracks it leaves. Effects (effects.ts) keeps one and
// passes it each aim of a cast as it reads it, its marks owned by the cast so a caster's death or an
// interrupt ends them, and draws no shockwave of its own for a strike. fx-strikes.ts draws it. Each
// mark is a function of display time, and on frames between ticks this allocates nothing. No
// Three.js and no DOM, so it can be tested.

import { TICKS_PER_SECOND, type CastAim, type CastEvent } from '@lotr-tactics/sim';
import type { Own } from './cast-fx.js';
import { dropShare } from './drops.js';
import { clamp01, easeIn, easeOut, smooth } from './easing.js';
import type { Droppable, Timed } from './effect-types.js';
import { HEX_SPACING, hexToWorld, ringReach, type Point } from './layout.js';
import { EFFECTS } from './look.js';
import { STRIKE_LOOKS } from './strike-looks.js';
import { prune } from './timed.js';

const T = TICKS_PER_SECOND;
const ticks = (seconds: number): number => seconds * T;
const TURN = Math.PI * 2;

/** The selectors whose blow a strike delivers to hexes: round its caster, in a cone from it, or an area. */
const STRIKE_SELECTORS: ReadonlySet<CastAim['select']> = new Set(['adjacentEnemies', 'enemiesWithin', 'cone', 'area']);

/** Whether an aim is a signature strike's: a blow struck at enemies' hexes round its caster, in a cone or an area. */
export function isStrike(aim: CastAim): boolean {
  return aim.side === 'enemy' && aim.delivery === 'strike' && aim.hexes.length > 0 && STRIKE_SELECTORS.has(aim.select);
}

/** One of a strike's hexes: heating from the cast, flashing as it lands, cooling to cracks. */
export interface MoltenHex extends Droppable {
  readonly x: number;
  readonly z: number;
  /** When its blow lands on it, a cone's later the further it is. */
  readonly land: number;
  readonly colour: number;
  readonly seed: number;
}

/** A strike's blow: the grit and the dark patch through the wind-up, then the swing, the shockwave, dust, rock and cracks. */
export interface StrikeBlow extends Droppable {
  /** The caster. */
  readonly unit: number;
  /** When it lands: its hexes' first landing. */
  readonly release: number;
  /** Where the caster swings from: its hex, or its dash's end. */
  readonly x: number;
  readonly z: number;
  /** The heart of the blow, where its shockwave and cracks spread from, and how far its hexes reach. */
  readonly cx: number;
  readonly cz: number;
  readonly reach: number;
  /** The swing's angle about the caster, from its start, and how far it turns, in radians. */
  readonly from: number;
  readonly span: number;
  /** A cone's blow sweeps its hexes, with no ring of shockwave round them. */
  readonly cone: boolean;
  readonly colour: number;
  readonly seed: number;
}

/** A hex at a moment (`heatInto`). */
export interface HeatState {
  /** How hot it has got through the wind-up, from 0 to 1, and dropping to 0 with an interrupt. */
  heat: number;
  /** Its white-hot flash as it lands, from 1, and its cracks' glow as it cools, each 0 before. */
  flash: number;
  cool: number;
}

/** A blow at a moment (`blowInto`). */
export interface BlowState {
  /** How far the wind-up has gathered, from 0 to 1, and dropping to 0 with an interrupt; 0 after the blow. */
  gather: number;
  /** How strong the swing's trail is, from 0 to 1. */
  trail: number;
  /** Seconds since the blow, below 0 before it. */
  age: number;
  /** How far the shockwave and the cracks are through, from 0 at the blow; below 0 before. */
  wave: number;
  cracks: number;
}

/**
 * The swing round `pivot` that sweeps through `points`: across the widest gap between them the other
 * way, from STRIKE_LOOKS.swing.pad before the first to as far past the last, a whole turn at most;
 * a whole turn when they are all round it, with no gap wider than a hex's.
 */
export function arcOf(pivot: Point, points: readonly Point[]): { from: number; span: number } {
  const { pad } = STRIKE_LOOKS.swing;
  const angles: number[] = [];
  for (const p of points) if (Math.hypot(p.x - pivot.x, p.z - pivot.z) > 0.3) angles.push(Math.atan2(p.z - pivot.z, p.x - pivot.x));
  if (angles.length === 0) return { from: 0, span: TURN };
  angles.sort((a, b) => a - b);
  // The widest gap, wrapping round from the last angle to the first.
  let gap = angles[0]! + TURN - angles.at(-1)!;
  let after = angles[0]!;
  for (let i = 1; i < angles.length; i++) {
    if (angles[i]! - angles[i - 1]! > gap) {
      gap = angles[i]! - angles[i - 1]!;
      after = angles[i]!;
    }
  }
  // All round it, with no gap wider than a hex's: a whole turn.
  if (gap <= Math.PI / 3 + 0.01) return { from: after, span: TURN };
  const span = Math.min(TURN, TURN - gap + 2 * pad);
  return { from: span >= TURN ? after : after - pad, span };
}

/** How far a blow's swing has gone at `time`, from 0 as it sets off STRIKE_LOOKS.swing.lead before the blow to 1 as it ends, smoothly. */
export function swingAt(blow: StrikeBlow, time: number): number {
  const { lead, follow } = STRIKE_LOOKS.swing;
  return smooth((time - (blow.release - ticks(lead))) / ticks(lead + follow));
}

export class Strikes {
  /** Reduced motion: no swing, grit, dust, rock or embers, and the shockwave and cracks hold still. */
  still = false;
  readonly hexes: MoltenHex[] = [];
  readonly blows: StrikeBlow[] = [];
  private readonly lists: readonly Timed[][] = [this.hexes, this.blows];
  private seeds = 0;

  /**
   * An aim of a cast from `caster`, in its ability's `colour`: if it is a signature strike's, its
   * hexes and its blow, each needing the caster alive until it lands. Whether it is, so Effects draws
   * no shockwave of its own for it.
   */
  aim(e: CastEvent, aim: CastAim, colour: number, caster: Point, own: Own): boolean {
    if (!isStrike(aim)) return false;
    const cone = aim.select === 'cone';
    const round = aim.select !== 'area' && aim.centre !== null;
    const pivot = round ? hexToWorld(aim.centre!) : caster;
    const centre = aim.centre === null ? caster : hexToWorld(aim.centre);
    const points: Point[] = [];
    for (const h of aim.hexes) {
      const { x, z } = hexToWorld(h.hex);
      points.push({ x, z });
      // A cone's hexes land in a sweep out from the caster, as its rings did (EFFECTS.shockwave.sweep).
      const land = h.landTick + (cone ? ticks(EFFECTS.shockwave.sweep) * Math.max(0, Math.hypot(x - pivot.x, z - pivot.z) - HEX_SPACING) : 0);
      own(this.hexes, { start: e.tick, end: land + ticks(STRIKE_LOOKS.hexes.cool), x, z, land, colour, seed: this.seeds++, dropped: null }, h.landTick, h.landTick);
    }
    const release = aim.hexes[0]!.landTick;
    const { from, span } = arcOf(pivot, points);
    const { cracks, dust } = STRIKE_LOOKS;
    const end = release + ticks(Math.max(cracks.seconds, dust.seconds));
    const blow: StrikeBlow = { start: e.tick, end, unit: e.unit, release, x: pivot.x, z: pivot.z, cx: centre.x, cz: centre.z, reach: ringReach(centre, aim.hexes), from, span, cone, colour, seed: this.seeds++, dropped: null };
    own(this.blows, blow, release, release);
    return true;
  }

  /** Drops the marks that have ended by `time`. */
  prune(time: number, still: boolean): void {
    this.still = still;
    for (let i = 0; i < this.lists.length; i++) prune(this.lists[i]!, time);
  }

  /** A hex at `time`, into `out`. */
  heatInto(out: HeatState, hex: MoltenHex, time: number): HeatState {
    if (time < hex.land || hex.dropped !== null) {
      out.heat = clamp01((time - hex.start) / Math.max(1, hex.land - hex.start)) * dropShare(hex, time);
      out.flash = out.cool = 0;
    } else {
      const x = (time - hex.land) / ticks(STRIKE_LOOKS.hexes.cool);
      out.heat = 0;
      out.flash = 1 - easeOut(Math.min(1, x * 3.5));
      out.cool = (1 - easeIn(Math.min(1, x))) * smooth(x * 5);
    }
    return out;
  }

  /** A blow at `time`, into `out`. */
  blowInto(out: BlowState, blow: StrikeBlow, time: number): BlowState {
    const { swing, wave, cracks } = STRIKE_LOOKS;
    const winding = time < blow.release || blow.dropped !== null;
    out.gather = winding ? easeIn(clamp01((time - blow.start) / ticks(0.4))) * dropShare(blow, time) : 0;
    const setOff = blow.release - ticks(swing.lead);
    out.trail = blow.dropped !== null ? 0 : time < blow.release ? smooth((time - setOff) / ticks(0.06)) : 1 - smooth((time - blow.release - ticks(0.08)) / ticks(swing.fade));
    out.age = blow.dropped !== null ? -1 : (time - blow.release) / T;
    out.wave = blow.dropped !== null ? -1 : (time - blow.release) / ticks(wave.seconds);
    out.cracks = blow.dropped !== null ? -1 : (time - blow.release) / ticks(cracks.seconds);
    return out;
  }
}
