import { TICKS_PER_SECOND, type CombatEvent } from '@lotr-tactics/sim';
import { clamp01, easeIn, easeOut } from './easing.js';
import type { Timed } from './effect-types.js';
import type { Playback } from './playback.js';
import { POISON_LOOKS } from './poison-looks.js';

const T = TICKS_PER_SECOND;
const ticks = (seconds: number): number => seconds * T;

export const DROP_GAP = T / POISON_LOOKS.drop.rate;
const GATHER = ticks(POISON_LOOKS.drop.gather);
const FALL = ticks(POISON_LOOKS.drop.fall);
const RING = ticks(POISON_LOOKS.ring.seconds);
const DROP_LIFE = GATHER + FALL + RING;
const SHRINK = ticks(POISON_LOOKS.shrink);

export interface Drip extends Timed {
  readonly unit: number;
  until: number;
  died: number;
}

export interface DropState {
  fall: number;
  size: number;
  ring: number;
}

export class Poisons {
  still = false;
  readonly drips: Drip[] = [];
  private read = 0;

  constructor(readonly playback: Playback) {}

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

  firstDrop(drip: Drip, time = this.playback.time): number {
    return Math.max(0, Math.ceil((time - drip.start - DROP_LIFE) / DROP_GAP));
  }

  lastDrop(drip: Drip, time = this.playback.time): number {
    const until = Math.min(time, drip.until - 1e-9, drip.died - 1e-9);
    return Math.floor((until - drip.start) / DROP_GAP);
  }

  dropInto(out: DropState, drip: Drip, k: number, time = this.playback.time): boolean {
    const born = drip.start + k * DROP_GAP;
    const age = time - born;
    if (k < 0 || age < 0 || age >= DROP_LIFE || born >= drip.until || born >= drip.died) return false;
    const going = time < drip.died ? 1 : 1 - clamp01((time - drip.died) / SHRINK);
    if (going <= 0) return false;
    out.size = easeOut(age / GATHER) * going;
    out.fall = age < GATHER ? 0 : easeIn(clamp01((age - GATHER) / FALL));
    out.ring = age < GATHER + FALL ? -1 : (age - GATHER - FALL) / RING;
    if (out.ring >= 0) out.size = 0;
    return true;
  }

  beadSize(drip: Drip, time = this.playback.time): number {
    if (time < drip.start) return 0;
    const gone = Math.min(drip.until, drip.died);
    const going = time < gone ? 1 : 1 - clamp01((time - gone) / SHRINK);
    return easeOut((time - drip.start) / ticks(POISON_LOOKS.bead.grow)) * going;
  }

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
      const drip = this.drips.find((d) => d.unit === e.target && d.until > e.tick && d.died === Infinity);
      if (drip === undefined) this.drips.push({ start: e.tick, end: until + Math.max(DROP_LIFE, SHRINK), unit: e.target, until, died: Infinity });
      else {
        drip.until = Math.max(drip.until, until);
        drip.end = drip.until + Math.max(DROP_LIFE, SHRINK);
      }
    } else if (e.type === 'death') {
      for (const drip of this.drips) {
        if (drip.unit !== e.unit || drip.died !== Infinity || drip.end <= e.tick) continue;
        drip.died = e.tick;
        drip.end = Math.max(drip.start, Math.min(drip.end, e.tick + SHRINK));
      }
    }
  }
}
