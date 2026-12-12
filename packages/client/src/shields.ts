import { TICKS_PER_SECOND, type DamageEvent, type ShieldEvent } from '@lotr-tactics/sim';
import { clamp01, easeOut, smooth } from './easing.js';
import type { Timed } from './effect-types.js';
import { SHIELD_LOOKS } from './shield-looks.js';
import { prune } from './timed.js';

const T = TICKS_PER_SECOND;
const ticks = (seconds: number): number => seconds * T;

export interface Aegis extends Timed {
  readonly unit: number;
  pop: number;
  broke: boolean;
  readonly wear: number[];
  readonly blows: number[];
}

export interface ShieldLanding extends Timed {
  readonly unit: number;
  readonly seed: number;
}

export interface ShieldBlow extends Timed {
  readonly unit: number;
  readonly source: number;
  readonly seed: number;
}

export interface ShieldBreak extends Timed {
  readonly unit: number;
  readonly seed: number;
}

export interface AegisState {
  size: number;
  strength: number;
  crack: number;
  left: number;
}

interface Pooled {
  amount: number;
  readonly expires: number;
}

export class Shields {
  still = false;
  readonly aegises: Aegis[] = [];
  readonly landings: ShieldLanding[] = [];
  readonly blows: ShieldBlow[] = [];
  readonly breaks: ShieldBreak[] = [];
  private readonly lists: readonly Timed[][] = [this.aegises, this.landings, this.blows, this.breaks];
  private readonly pools: Pooled[][] = [];
  private readonly given: number[] = [];
  private seeds = 0;

  shield(e: ShieldEvent, cast: boolean): void {
    const pool = this.poolOf(e.target, e.tick);
    const later = pool.findIndex((s) => s.expires > e.expiresTick);
    pool.splice(later === -1 ? pool.length : later, 0, { amount: e.amount, expires: e.expiresTick });
    const total = sum(pool);
    this.given[e.target] = total;
    const aegis = this.live(e.target, e.tick);
    if (aegis === undefined) {
      this.aegises.push({ start: e.tick, end: e.expiresTick, unit: e.target, pop: e.tick, broke: false, wear: [e.tick, 1], blows: [] });
    } else {
      aegis.end = Math.max(aegis.end, e.expiresTick);
      aegis.pop = e.tick;
      aegis.wear.push(e.tick, 1);
    }
    if (cast && e.gift === null) this.landings.push({ start: e.tick, end: e.tick + ticks(SHIELD_LOOKS.land.seconds), unit: e.target, seed: this.seeds++ });
  }

  damage(e: DamageEvent): void {
    if (e.absorbed <= 0) return;
    const aegis = this.live(e.target, e.tick);
    if (aegis === undefined) return;
    const pool = this.poolOf(e.target, e.tick);
    let rest = e.absorbed;
    while (rest > 0 && pool.length > 0) {
      const first = pool[0]!;
      const taken = Math.min(first.amount, rest);
      first.amount -= taken;
      rest -= taken;
      if (first.amount <= 1e-9) pool.shift();
    }
    aegis.blows.push(e.tick, e.source);
    this.blows.push({ start: e.tick, end: e.tick + ticks(SHIELD_LOOKS.hit.seconds), unit: e.target, source: e.source, seed: this.seeds++ });
    if (e.amount > e.absorbed || pool.length === 0) {
      pool.length = 0;
      aegis.end = e.tick;
      aegis.broke = true;
      aegis.wear.push(e.tick, 0);
      this.breaks.push({ start: e.tick, end: e.tick + ticks(SHIELD_LOOKS.break.seconds), unit: e.target, seed: this.seeds++ });
      return;
    }
    aegis.wear.push(e.tick, clamp01(sum(pool) / (this.given[e.target] ?? 1)));
  }

  death(unit: number, tick: number): void {
    this.pools[unit] = [];
    const aegis = this.live(unit, tick);
    if (aegis !== undefined) aegis.end = Math.max(aegis.start, Math.min(aegis.end, tick + ticks(SHIELD_LOOKS.shell.fade)));
  }

  prune(time: number, still: boolean): void {
    this.still = still;
    for (let i = 0; i < this.lists.length; i++) prune(this.lists[i]!, time);
  }

  aegisInto(out: AegisState, aegis: Aegis, time: number): AegisState {
    const { grow, from, fade, strength, crackFrom, crack, flickerBelow, flicker } = SHIELD_LOOKS.shell;
    const left = this.leftAt(aegis, time);
    const x = clamp01((time - aegis.pop) / ticks(grow));
    const pop = x >= 1 ? 1 : 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2;
    const first = aegis.pop === aegis.start;
    out.size = first ? from + (1 - from) * pop : pop;
    const span = ticks(fade);
    const going = aegis.broke ? (time < aegis.end ? 1 : 0) : 1 - smooth((time - (aegis.end - span)) / span);
    const seconds = time / T;
    const wobble = this.still || left >= flickerBelow ? 1 : 1 - flicker * (0.5 + 0.5 * Math.sin(seconds * 43) * Math.sin(seconds * 17));
    out.strength = easeOut(x * 2) * going * (strength[0] + (strength[1] - strength[0]) * left) * wobble;
    out.crack = crack * clamp01((1 - left - crackFrom) / (1 - crackFrom));
    out.left = left;
    return out;
  }

  leftAt(aegis: Aegis, time: number): number {
    const { wear } = aegis;
    let left = 1;
    for (let i = 0; i < wear.length; i += 2) {
      if (wear[i]! > time) break;
      left = wear[i + 1]!;
    }
    return left;
  }

  private live(unit: number, tick: number): Aegis | undefined {
    for (let i = this.aegises.length - 1; i >= 0; i--) {
      const a = this.aegises[i]!;
      if (a.unit === unit && a.end > tick) return a;
    }
    return undefined;
  }

  private poolOf(unit: number, tick: number): Pooled[] {
    const pool = (this.pools[unit] ??= []);
    for (let i = pool.length - 1; i >= 0; i--) if (pool[i]!.expires <= tick) pool.splice(i, 1);
    return pool;
  }
}

function sum(pool: readonly Pooled[]): number {
  let total = 0;
  for (const s of pool) total += s.amount;
  return total;
}
