// Spell bolts in a fight (docs/viewer-spec.md section 5, Spell bolts): an ability's projectile of
// kind `bolt` that flies straight to a unit, as a ball of living fire kindled at its caster's hand
// through the wind-up, flying as Effects' missile does, and bursting on each unit it strikes, where it
// catches and burns a moment. Effects (effects.ts) keeps one, passes it each cast and each damage
// event as it reads them, the kindling owned by the cast so a caster's death or an interrupt ends it,
// and draws no other look for its missiles. fx-bolts.ts draws it. Each mark is a function of display
// time, and on frames between ticks this allocates nothing. No Three.js and no DOM, so it can be tested.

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

/** Whether a missile is a spell bolt's: a bolt flying straight, not lobbed. */
export function isSpellBolt(missile: Missile): boolean {
  return missile.kind === 'bolt' && !missile.lob;
}

/** The fire kindling at a caster's hand through its wind-up, until its sparks as it leaves have gone. */
export interface Kindle extends Droppable {
  readonly unit: number;
  readonly release: number;
  readonly colour: number;
}

/** A spell bolt striking a unit: its burst, the fire catching on it, its ring, pool and scorch. */
export interface BoltStrike extends Timed {
  /** The unit struck, which the fire burns on. */
  readonly unit: number;
  readonly colour: number;
  readonly seed: number;
}

export class Bolts {
  /** Reduced motion: no puffs, smoke, sparks or embers, and the fire holds still. */
  still = false;
  readonly kindles: Kindle[] = [];
  readonly strikes: BoltStrike[] = [];
  private readonly lists: readonly Timed[][] = [this.kindles, this.strikes];
  private seeds = 0;

  /** A cast in `look`: if it looses a spell bolt, the fire kindling at its caster's hand, needing nothing more of it than its glow does. */
  cast(e: CastEvent, look: AbilityLook, own: Own): void {
    if (look.projectile !== 'bolt' || !e.aims.some((aim) => aim.delivery === 'projectile' && aim.units.length > 0)) return;
    const end = e.releaseTick + ticks(BOLT_LOOKS.kindle.sparkSeconds);
    own(this.kindles, { start: e.tick, end, unit: e.unit, release: e.releaseTick, colour: look.colour, dropped: null }, Infinity, e.releaseTick);
  }

  /** A `damage` event: if a spell bolt among `missiles` lands with it, its strike on the unit, once a bolt. */
  damage(e: DamageEvent, missiles: readonly Missile[]): void {
    if (e.kind !== 'ability') return;
    const bolt = missiles.find((m) => isSpellBolt(m) && m.to === e.target && m.end === e.tick);
    if (bolt === undefined || this.strikes.some((s) => s.unit === e.target && s.start === e.tick)) return;
    this.strikes.push({ start: e.tick, end: e.tick + ticks(BOLT_LOOKS.strike.scorchSeconds), unit: e.target, colour: bolt.colour, seed: this.seeds++ });
  }

  /** Drops the marks that have ended by `time`. */
  prune(time: number, still: boolean): void {
    this.still = still;
    for (let i = 0; i < this.lists.length; i++) prune(this.lists[i]!, time);
  }

  /** How far a kindling has grown at `time`, from 0 to 1, until it leaves; 0 after, and dropping to 0 with an interrupt. */
  kindleAt(kindle: Kindle, time: number): number {
    const { delay, grow } = BOLT_LOOKS.kindle;
    if (time >= kindle.release && kindle.dropped === null) return 0;
    return easeOut(clamp01((time - kindle.start - ticks(delay)) / ticks(grow))) * dropShare(kindle, time);
  }
}
