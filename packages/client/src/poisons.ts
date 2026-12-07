// Roster slice D's poison in a fight (docs/viewer-spec.md section 5, Poison and Wounded): the drops of
// venom that fall from a poisoned unit, from its first poison's `status` event until the latest of its
// poisons expires or it dies, one fall however many poisons it has. Effects (effects.ts) keeps one and
// updates it as it reads the fight's events; fx-poisons.ts draws it. A poison's damage number and
// chunk are the playback's and Effects' own, without a blow's push, squash or sparks; Wounded is the
// label's icon and the card's line, and draws nothing here. Each drop is a function of display time,
// and on frames between ticks this allocates nothing. No Three.js and no DOM, so it can be tested.

import { TICKS_PER_SECOND, type CombatEvent } from '@lotr-tactics/sim';
import { clamp01, easeIn, easeOut } from './easing.js';
import type { Timed } from './effect-types.js';
import type { Playback } from './playback.js';
import { POISON_LOOKS } from './poison-looks.js';

const T = TICKS_PER_SECOND;
const ticks = (seconds: number): number => seconds * T;

/** Ticks between one drop and the next. */
export const DROP_GAP = T / POISON_LOOKS.drop.rate;
/** Ticks a drop gathers, falls, and then its ring spreads. */
const GATHER = ticks(POISON_LOOKS.drop.gather);
const FALL = ticks(POISON_LOOKS.drop.fall);
const RING = ticks(POISON_LOOKS.ring.seconds);
/** Ticks a drop shows, from when it starts to gather until its ring has gone. */
const DROP_LIFE = GATHER + FALL + RING;
const SHRINK = ticks(POISON_LOOKS.shrink);

/**
 * A poisoned unit's fall of drops: from its first poison's `status` event, a drop gathering every
 * DROP_GAP ticks until `until`, the latest of its poisons' expiries, or its death. It ends once the
 * last drop's ring has gone, or POISON_LOOKS.shrink after its unit's death.
 */
export interface Drip extends Timed {
  readonly unit: number;
  /** The tick the last of its unit's poisons expires, after which no drop gathers. */
  until: number;
  /** The tick its unit died, from which its drops shrink away; Infinity while it lives. */
  died: number;
}

/** A drop at a moment (`dropInto`). */
export interface DropState {
  /** How far it has fallen, from 0 at the chest to 1 on the ground; 0 while it gathers. */
  fall: number;
  /** Its size, from 0 to 1: swelling as it gathers, then whole, and shrinking away as its unit dies. */
  size: number;
  /** How far its ring has spread on the ground, from 0 as it lands to 1; −1 before it lands. */
  ring: number;
}

export class Poisons {
  /** Reduced motion: a still bead at the chest instead of the falling drops. */
  still = false;
  readonly drips: Drip[] = [];
  private read = 0;

  constructor(readonly playback: Playback) {}

  /** Reads the events of the ticks processed since the last call, and drops the falls that have ended. */
  update(still: boolean): void {
    this.still = still;
    const { events } = this.playback.combat;
    for (; this.read < events.length; this.read++) this.record(events[this.read]!);
    const time = this.playback.time;
    let kept = 0;
    for (let i = 0; i < this.drips.length; i++) {
      const drip = this.drips[i]!;
      if (drip.end > time && drip.end > drip.start) this.drips[kept++] = drip;
    }
    this.drips.length = kept;
  }

  /** The first drop of a drip that may show at `time`, by its number from 0. */
  firstDrop(drip: Drip, time = this.playback.time): number {
    return Math.max(0, Math.ceil((time - drip.start - DROP_LIFE) / DROP_GAP));
  }

  /** The last drop of a drip that may show at `time`: the newest that has started to gather, and none after its last poison or its unit's death. */
  lastDrop(drip: Drip, time = this.playback.time): number {
    const until = Math.min(time, drip.until - 1e-9, drip.died - 1e-9);
    return Math.floor((until - drip.start) / DROP_GAP);
  }

  /** Drop `k` of a drip at `time`: false if it doesn't show then. */
  dropInto(out: DropState, drip: Drip, k: number, time = this.playback.time): boolean {
    const born = drip.start + k * DROP_GAP;
    const age = time - born;
    if (k < 0 || age < 0 || age >= DROP_LIFE || born >= drip.until || born >= drip.died) return false;
    const going = time < drip.died ? 1 : 1 - clamp01((time - drip.died) / SHRINK);
    if (going <= 0) return false;
    out.size = easeOut(age / GATHER) * going;
    out.fall = age < GATHER ? 0 : easeIn(clamp01((age - GATHER) / FALL));
    out.ring = age < GATHER + FALL ? -1 : (age - GATHER - FALL) / RING;
    // Once it has landed, the drop itself is gone; only its ring shows.
    if (out.ring >= 0) out.size = 0;
    return true;
  }

  /**
   * The still bead's size at `time`, from 0 to 1, under reduced motion: growing in as the first
   * poison lands, and shrinking away as the last expires or the unit dies; 0 when it doesn't show.
   */
  beadSize(drip: Drip, time = this.playback.time): number {
    if (time < drip.start) return 0;
    const gone = Math.min(drip.until, drip.died);
    const going = time < gone ? 1 : 1 - clamp01((time - gone) / SHRINK);
    return easeOut((time - drip.start) / ticks(POISON_LOOKS.bead.grow)) * going;
  }

  /** Whether a unit is poisoned at `time`, as its drops show it. */
  poisoned(unit: number, time = this.playback.time): boolean {
    for (let i = 0; i < this.drips.length; i++) {
      const drip = this.drips[i]!;
      if (drip.unit === unit && drip.start <= time && time < Math.min(drip.until, drip.died)) return true;
    }
    return false;
  }

  private record(e: CombatEvent): void {
    if (e.type === 'status' && e.status === 'poison') {
      const until = e.expiresTick ?? e.tick;
      // Several poisons on a unit draw one fall, to the latest's expiry.
      const drip = this.drips.find((d) => d.unit === e.target && d.until > e.tick && d.died === Infinity);
      if (drip === undefined) this.drips.push({ start: e.tick, end: until + Math.max(DROP_LIFE, SHRINK), unit: e.target, until, died: Infinity });
      else {
        drip.until = Math.max(drip.until, until);
        drip.end = drip.until + Math.max(DROP_LIFE, SHRINK);
      }
    } else if (e.type === 'death') {
      // Never past the unit's death: what shows shrinks away, as its status marks do.
      for (const drip of this.drips) {
        if (drip.unit !== e.unit || drip.died !== Infinity || drip.end <= e.tick) continue;
        drip.died = e.tick;
        drip.end = Math.max(drip.start, Math.min(drip.end, e.tick + SHRINK));
      }
    }
  }
}
