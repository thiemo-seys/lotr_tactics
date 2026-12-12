import { TICKS_PER_SECOND, type CastEvent, type DamageEvent } from '@lotr-tactics/sim';
import { BOLT_LOOKS } from './bolt-looks.js';
import type { Own } from './cast-fx.js';
import { dropShare } from './drops.js';
import { clamp01, easeOut } from './easing.js';
import type { Droppable, Missile, Timed } from './effect-types.js';
import type { AbilityLook } from './look.js';
import { prune } from './timed.js';

const T = TICKS_PER_SECOND;
const ticks = (seconds: number): number => seconds * T;

export function isSpellBolt(missile: Missile): boolean {
  return missile.kind === 'bolt' && !missile.lob;
}

export interface Kindle extends Droppable {
  readonly unit: number;
  readonly release: number;
  readonly colour: number;
}

export interface BoltStrike extends Timed {
  readonly unit: number;
  readonly colour: number;
  readonly seed: number;
}

export class Bolts {
  still = false;
  readonly kindles: Kindle[] = [];
  readonly strikes: BoltStrike[] = [];
  private readonly lists: readonly Timed[][] = [this.kindles, this.strikes];
  private seeds = 0;

  cast(e: CastEvent, look: AbilityLook, own: Own): void {
    if (look.projectile !== 'bolt' || !e.aims.some((aim) => aim.delivery === 'projectile' && aim.units.length > 0)) return;
    const end = e.releaseTick + ticks(BOLT_LOOKS.kindle.sparkSeconds);
    own(this.kindles, { start: e.tick, end, unit: e.unit, release: e.releaseTick, colour: look.colour, dropped: null }, Infinity, e.releaseTick);
  }

  damage(e: DamageEvent, missiles: readonly Missile[]): void {
    if (e.kind !== 'ability') return;
    const bolt = missiles.find((m) => isSpellBolt(m) && m.to === e.target && m.end === e.tick);
    if (bolt === undefined || this.strikes.some((s) => s.unit === e.target && s.start === e.tick)) return;
    this.strikes.push({ start: e.tick, end: e.tick + ticks(BOLT_LOOKS.strike.scorchSeconds), unit: e.target, colour: bolt.colour, seed: this.seeds++ });
  }

  prune(time: number, still: boolean): void {
    this.still = still;
    for (let i = 0; i < this.lists.length; i++) prune(this.lists[i]!, time);
  }

  kindleAt(kindle: Kindle, time: number): number {
    const { delay, grow } = BOLT_LOOKS.kindle;
    if (time >= kindle.release && kindle.dropped === null) return 0;
    return easeOut(clamp01((time - kindle.start - ticks(delay)) / ticks(grow))) * dropShare(kindle, time);
  }
}
