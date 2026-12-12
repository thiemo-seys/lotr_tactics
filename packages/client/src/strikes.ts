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

const STRIKE_SELECTORS: ReadonlySet<CastAim['select']> = new Set(['adjacentEnemies', 'enemiesWithin', 'cone', 'area']);

export function isStrike(aim: CastAim): boolean {
  return aim.side === 'enemy' && aim.delivery === 'strike' && aim.hexes.length > 0 && STRIKE_SELECTORS.has(aim.select);
}

export interface MoltenHex extends Droppable {
  readonly x: number;
  readonly z: number;
  readonly land: number;
  readonly colour: number;
  readonly seed: number;
}

export interface StrikeBlow extends Droppable {
  readonly unit: number;
  readonly release: number;
  readonly x: number;
  readonly z: number;
  readonly cx: number;
  readonly cz: number;
  readonly reach: number;
  readonly from: number;
  readonly span: number;
  readonly cone: boolean;
  readonly colour: number;
  readonly seed: number;
}

export interface HeatState {
  heat: number;
  flash: number;
  cool: number;
}

export interface BlowState {
  gather: number;
  trail: number;
  age: number;
  wave: number;
  cracks: number;
}

export function arcOf(pivot: Point, points: readonly Point[]): { from: number; span: number } {
  const { pad } = STRIKE_LOOKS.swing;
  const angles: number[] = [];
  for (const p of points) if (Math.hypot(p.x - pivot.x, p.z - pivot.z) > 0.3) angles.push(Math.atan2(p.z - pivot.z, p.x - pivot.x));
  if (angles.length === 0) return { from: 0, span: TURN };
  angles.sort((a, b) => a - b);
  let gap = angles[0]! + TURN - angles.at(-1)!;
  let after = angles[0]!;
  for (let i = 1; i < angles.length; i++) {
    if (angles[i]! - angles[i - 1]! > gap) {
      gap = angles[i]! - angles[i - 1]!;
      after = angles[i]!;
    }
  }
  if (gap <= Math.PI / 3 + 0.01) return { from: after, span: TURN };
  const span = Math.min(TURN, TURN - gap + 2 * pad);
  return { from: span >= TURN ? after : after - pad, span };
}

export function swingAt(blow: StrikeBlow, time: number): number {
  const { lead, follow } = STRIKE_LOOKS.swing;
  return smooth((time - (blow.release - ticks(lead))) / ticks(lead + follow));
}

export class Strikes {
  still = false;
  readonly hexes: MoltenHex[] = [];
  readonly blows: StrikeBlow[] = [];
  private readonly lists: readonly Timed[][] = [this.hexes, this.blows];
  private seeds = 0;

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

  prune(time: number, still: boolean): void {
    this.still = still;
    for (let i = 0; i < this.lists.length; i++) prune(this.lists[i]!, time);
  }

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
