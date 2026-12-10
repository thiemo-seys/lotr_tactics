// Shields in a fight (docs/viewer-spec.md section 5, Shields): the aegis of light round a shielded
// unit, how worn it is, the blows it absorbs, the column of light that drops an ability's shield on,
// and the shell breaking as damage uses the last of it up. Effects (effects.ts) keeps one and passes
// it the fight's `shield`, `damage` and `death` events as it reads them; fx-shields.ts draws it. Each
// mark is a function of display time, and on frames between ticks this allocates nothing. No
// Three.js and no DOM, so it can be tested.

import { TICKS_PER_SECOND, type DamageEvent, type ShieldEvent } from '@lotr-tactics/sim';
import { clamp01, easeOut, smooth } from './easing.js';
import type { Timed } from './effect-types.js';
import { SHIELD_LOOKS } from './shield-looks.js';

const T = TICKS_PER_SECOND;
const ticks = (seconds: number): number => seconds * T;

/**
 * The shell round a shielded unit, from its first shield until the last expires, damage uses the last
 * of them up, or the unit dies. A new shield while it lasts pops it again, as good as new.
 */
export interface Aegis extends Timed {
  readonly unit: number;
  /** The last tick a shield came, which it pops from. */
  pop: number;
  /** Whether damage used it up at `end`, so it breaks rather than fading. */
  broke: boolean;
  /** How much of it is left after each change, from 1 down to 0: tick, then share, in pairs. */
  readonly wear: number[];
  /** The blows it absorbed: tick, then the unit that struck, in pairs. */
  readonly blows: number[];
}

/** An ability's shield landing on a unit: the column of light, the sparks spiralling in and the ring. */
export interface ShieldLanding extends Timed {
  readonly unit: number;
  readonly seed: number;
}

/** A blow a shell absorbed: sparks off it where it struck, and a glow. */
export interface ShieldBlow extends Timed {
  readonly unit: number;
  readonly source: number;
  readonly seed: number;
}

/** A shell breaking, as damage uses the last of it up: shards, sparks, a flash and a ring. */
export interface ShieldBreak extends Timed {
  readonly unit: number;
  readonly seed: number;
}

/** A shell at a moment (`aegisInto`). */
export interface AegisState {
  /** How big it is, from 0 to 1 of its size, past 1 as it pops. */
  size: number;
  /** How bright it is, from 0 to 1: growing in, wearing, fading as it expires, flickering when low. */
  strength: number;
  /** How far it has cracked, from 0 to 1. */
  crack: number;
  /** How much of it is left, from 1 to 0. */
  left: number;
}

/** A shield in a unit's pool, as the sim keeps them (sim-spec section 12.1). */
interface Pooled {
  amount: number;
  readonly expires: number;
}

export class Shields {
  /** Reduced motion: no column, no flicker and no sparks off a blow; the shell, its wear and its break stay. */
  still = false;
  readonly aegises: Aegis[] = [];
  readonly landings: ShieldLanding[] = [];
  readonly blows: ShieldBlow[] = [];
  readonly breaks: ShieldBreak[] = [];
  private readonly lists: readonly Timed[][] = [this.aegises, this.landings, this.blows, this.breaks];
  /** Each unit's shields, earliest-expiring first, as they absorb damage, by unit id. */
  private readonly pools: Pooled[][] = [];
  /** What each unit's pool held as its latest shield came, which its wear is a share of. */
  private readonly given: number[] = [];
  private seeds = 0;

  /** A `shield` event, `cast` when it is an ability's landing rather than a trait's, an item's or a Gift's. */
  shield(e: ShieldEvent, cast: boolean): void {
    const pool = this.poolOf(e.target, e.tick);
    // After every shield that expires no later, as the sim orders them.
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

  /** A `damage` event: what a shield absorbed wears the shell, and using the last of it up breaks it. */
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
    // Damage past what the shields held, or none of them left, uses the shell up.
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

  /** A unit died on `tick`: its shell goes with it, fading out, and its shields with it. */
  death(unit: number, tick: number): void {
    this.pools[unit] = [];
    const aegis = this.live(unit, tick);
    if (aegis !== undefined) aegis.end = Math.max(aegis.start, Math.min(aegis.end, tick + ticks(SHIELD_LOOKS.shell.fade)));
  }

  /** Drops the marks that have ended by `time`. */
  prune(time: number, still: boolean): void {
    this.still = still;
    for (let i = 0; i < this.lists.length; i++) prune(this.lists[i]!, time);
  }

  /** A shell's size, strength, cracks and what is left of it at `time` (ticks). */
  aegisInto(out: AegisState, aegis: Aegis, time: number): AegisState {
    const { grow, from, fade, strength, crackFrom, crack, flickerBelow, flicker } = SHIELD_LOOKS.shell;
    const left = this.leftAt(aegis, time);
    // Popping in, past its size and back, as each shield comes.
    const x = clamp01((time - aegis.pop) / ticks(grow));
    const pop = x >= 1 ? 1 : 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2;
    const first = aegis.pop === aegis.start;
    out.size = first ? from + (1 - from) * pop : pop;
    // Fading as it expires; a broken one goes at once, as its shards take over.
    const span = ticks(fade);
    const going = aegis.broke ? (time < aegis.end ? 1 : 0) : 1 - smooth((time - (aegis.end - span)) / span);
    const seconds = time / T;
    const wobble = this.still || left >= flickerBelow ? 1 : 1 - flicker * (0.5 + 0.5 * Math.sin(seconds * 43) * Math.sin(seconds * 17));
    out.strength = easeOut(x * 2) * going * (strength[0] + (strength[1] - strength[0]) * left) * wobble;
    out.crack = crack * clamp01((1 - left - crackFrom) / (1 - crackFrom));
    out.left = left;
    return out;
  }

  /** How much of a shell is left at `time`, from 1 to 0. */
  leftAt(aegis: Aegis, time: number): number {
    const { wear } = aegis;
    let left = 1;
    for (let i = 0; i < wear.length; i += 2) {
      if (wear[i]! > time) break;
      left = wear[i + 1]!;
    }
    return left;
  }

  /** The unit's shell that lasts past `tick`, if any. */
  private live(unit: number, tick: number): Aegis | undefined {
    for (let i = this.aegises.length - 1; i >= 0; i--) {
      const a = this.aegises[i]!;
      if (a.unit === unit && a.end > tick) return a;
    }
    return undefined;
  }

  /** A unit's pool on `tick`, without the shields that have expired by then. */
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

/** Drops the marks that have ended by `time`, in place, so the list stays the same array. */
function prune(list: Timed[], time: number): void {
  let kept = 0;
  for (let i = 0; i < list.length; i++) {
    const mark = list[i]!;
    if (mark.end > time && mark.end > mark.start) list[kept++] = mark;
  }
  list.length = kept;
}
