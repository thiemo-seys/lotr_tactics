import { TICKS_PER_SECOND, type CombatEvent } from '@lotr-tactics/sim';
import { smooth } from './easing.js';
import type { Timed } from './effect-types.js';
import type { Playback } from './playback.js';
import { prune } from './timed.js';
import { UNSEEN_LOOKS } from './unseen-looks.js';

const T = TICKS_PER_SECOND;
const ticks = (seconds: number): number => seconds * T;

export interface Unseen extends Timed {
  readonly unit: number;
  back: number;
  readonly seed: number;
}

export interface UnseenState {
  going: number;
  coming: number;
  body: number;
  outline: number;
  shadow: number;
  age: number;
  left: number;
}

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
  readonly list: Unseen[] = [];
  still = false;
  private readonly state: UnseenState = { going: -1, coming: -1, body: 1, outline: 0, shadow: 0, age: 0, left: 0 };

  constructor(private readonly playback: Playback) {}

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

  at(unit: number, time: number): Unseen | null {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const unseen = this.list[i]!;
      if (unseen.unit === unit && time >= unseen.start && time < unseen.end) return unseen;
    }
    return null;
  }

  opacity(unit: number, time: number): number {
    const unseen = this.at(unit, time);
    return unseen === null ? 1 : unseenInto(this.state, unseen, time, this.still).body;
  }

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
