// Into the Unseen (docs/viewer-spec.md section 5, Statuses, Into the Unseen): a unit that can't be
// targeted burns away upward into motes of pale light as it goes, with a dark ripple running out
// across the ground and a cold flare; while it is unseen, only a faint wavering outline, drifting motes
// and a dark spot on the ground stay where it is; as it comes back, the motes rush in and it forms
// again from the feet up. Effects (effects.ts) keeps one and passes it each event as it reads it;
// unseen-skins.ts draws the body's ghosts and fades the body, and fx-unseen.ts the rest. Each window
// is a function of display time, and on frames between ticks this allocates nothing. No Three.js and
// no DOM, so it can be tested.

import { TICKS_PER_SECOND, type CombatEvent } from '@lotr-tactics/sim';
import { smooth } from './easing.js';
import type { Timed } from './effect-types.js';
import type { Playback } from './playback.js';
import { prune } from './timed.js';
import { UNSEEN_LOOKS } from './unseen-looks.js';

const T = TICKS_PER_SECOND;
const ticks = (seconds: number): number => seconds * T;

/** A unit's time unseen, from when it goes to a little after it comes back, as its flare fades. */
export interface Unseen extends Timed {
  readonly unit: number;
  /** When it can be targeted again and has formed: its status's expiry, or its death or the fight's end if sooner. */
  back: number;
  readonly seed: number;
}

/** A unit unseen at a moment (`unseenInto`). */
export interface UnseenState {
  /** How far it has burnt away as it goes, from 0 to 1; -1 outside it. */
  going: number;
  /** How far it has formed again as it comes back, from 0 to 1; -1 outside it. */
  coming: number;
  /** How opaque its body is, from 1 to 0 as it goes and back to 1 as it comes back. */
  body: number;
  /** How bright its outline is, and how dark the spot under it, from 0 to 1. */
  outline: number;
  shadow: number;
  /** Seconds since it went, and until it comes back (below 0 after). */
  age: number;
  left: number;
}

/** The window of `unseen` at `time`, into `out`; `still` for reduced motion, which leaves out the burning and the forming. */
export function unseenInto(out: UnseenState, unseen: Unseen, time: number, still: boolean): UnseenState {
  const { fade, back, burn, form, outline, shadow } = UNSEEN_LOOKS;
  const age = (time - unseen.start) / T;
  const left = (unseen.back - time) / T;
  out.age = age;
  out.left = left;
  if (left <= 0) {
    out.going = out.coming = -1;
    out.body = 1;
    out.outline = out.shadow = 0;
    return out;
  }
  if (still) {
    out.going = out.coming = -1;
    out.body = 0;
    out.outline = out.shadow = 1;
    return out;
  }
  out.going = age < burn ? age / burn : -1;
  out.coming = left < form ? 1 - left / form : -1;
  out.body = Math.min(1, 1 - smooth(age / fade) + (left < back ? smooth(1 - left / back) : 0));
  out.outline = Math.max(0, Math.min(smooth((age - outline.after) / outline.grow), smooth((left - outline.before) / outline.shrink)));
  out.shadow = Math.min(smooth(age / shadow.grow), smooth(left / shadow.shrink));
  return out;
}

export class Unseens {
  /** Each window, live or still to come. */
  readonly list: Unseen[] = [];
  /** Whether reduced motion is on, as Effects last pruned. */
  still = false;
  private readonly state: UnseenState = { going: -1, coming: -1, body: 1, outline: 0, shadow: 0, age: 0, left: 0 };

  constructor(private readonly playback: Playback) {}

  /** Reads an event: an untargetable `status` starts a window, or extends the one that lasts. */
  event(e: CombatEvent): void {
    if (e.type !== 'status' || e.status !== 'untargetable') return;
    const back = e.expiresTick ?? Infinity;
    const death = this.playback.history(e.target).death;
    if (death !== null && death <= e.tick) return;
    const lasting = this.at(e.target, e.tick);
    if (lasting !== null && lasting.back > e.tick) {
      lasting.back = Math.max(lasting.back, back);
      lasting.end = lasting.back + ticks(UNSEEN_LOOKS.light.backSeconds);
      return;
    }
    this.list.push({ start: e.tick, end: back + ticks(UNSEEN_LOOKS.light.backSeconds), unit: e.target, back, seed: e.tick * 31 + e.target });
  }

  /** The window of `unit` live at `time`, or null: the newest, so one that starts as the last comes back wins. */
  at(unit: number, time: number): Unseen | null {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const unseen = this.list[i]!;
      if (unseen.unit === unit && time >= unseen.start && time < unseen.end) return unseen;
    }
    return null;
  }

  /** How opaque `unit`'s body is at `time`, from 1 seen to 0 unseen. */
  opacity(unit: number, time: number): number {
    const unseen = this.at(unit, time);
    return unseen === null ? 1 : unseenInto(this.state, unseen, time, this.still).body;
  }

  /** Brings each window's coming back forward to its unit's death or the fight's end, then drops those that have ended by `time`. */
  prune(time: number, still: boolean): void {
    this.still = still;
    const ended = this.playback.ended?.tick ?? Infinity;
    for (let i = 0; i < this.list.length; i++) {
      const unseen = this.list[i]!;
      const back = Math.max(unseen.start, Math.min(unseen.back, ended, this.playback.history(unseen.unit).death ?? Infinity));
      if (back === unseen.back) continue;
      unseen.back = back;
      unseen.end = back + ticks(UNSEEN_LOOKS.light.backSeconds);
    }
    prune(this.list, time);
  }
}
