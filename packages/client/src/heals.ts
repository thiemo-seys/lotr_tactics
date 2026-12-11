// An ability's heals in a fight (docs/viewer-spec.md section 5, Heals): the rune circle under the
// healer through its wind-up, the ribbon of light to each unit it heals, the bloom on each as the heal
// lands, and how much of the heal the health bar doesn't show yet as it fills. Effects (effects.ts)
// keeps one, passes it the casts of abilities that heal as it reads them, with their effects owned by
// the cast so a caster's death or an interrupt ends them, and their `heal` events; fx-heals.ts draws
// it. Heals from traits, items and Gifts, Grace's and lifesteal are not an ability's landing and show
// none of it. Each mark is a function of display time, and on frames between ticks this allocates
// nothing. No Three.js and no DOM, so it can be tested.

import { TICKS_PER_SECOND, type AbilityDef, type CastEvent, type HealEvent } from '@lotr-tactics/sim';
import { clamp01, easeOut, smooth } from './easing.js';
import type { Droppable, Timed } from './effect-types.js';
import { HEAL_LOOKS } from './heal-looks.js';
import { prune } from './timed.js';

const T = TICKS_PER_SECOND;
const ticks = (seconds: number): number => seconds * T;

/** The circle of runes under a healer, from its cast until a little after its release. */
export interface HealCircle extends Droppable {
  readonly unit: number;
  readonly release: number;
}

/** A ribbon of light from a healer to a unit its ability heals, arriving as the heal lands. */
export interface HealRibbon extends Timed {
  /** The healer. */
  readonly unit: number;
  readonly target: number;
  readonly land: number;
  /** Which way it swings out: 1 or −1, by the unit's place among those healed. */
  readonly side: number;
}

/** A heal landing on a unit: the circle of runes and column, motes, sparks, ring, flash and light, and its bar filling. */
export interface HealBloom extends Timed {
  readonly unit: number;
  readonly amount: number;
  readonly seed: number;
}

/** A ribbon at a moment: where along its curve its tail and head are, from 0 at the healer to 1 at the unit. */
export interface RibbonState {
  tail: number;
  head: number;
}

/** The part of a unit's latest heal that glows on its health bar, and how strongly, from 0 to 1. */
export interface HealedGlow {
  amount: number;
  strength: number;
}

/** Adds an effect of a cast to its list, owned by the cast, as effects.ts's Own. */
type Own = <E extends Timed>(list: E[], effect: E, needs: number, comes: number) => void;

export class Heals {
  /** Reduced motion: no ribbon, column, motes or sparks; the circles of runes hold still, and the rest stays. */
  still = false;
  readonly circles: HealCircle[] = [];
  readonly ribbons: HealRibbon[] = [];
  readonly blooms: HealBloom[] = [];
  private readonly lists: readonly Timed[][] = [this.circles, this.ribbons, this.blooms];
  private seeds = 0;

  /**
   * A cast of `ability`: if a step of it heals allies, the circle under the caster, needing it alive,
   * and a ribbon to each unit the step locked, needing it alive until it lands.
   */
  cast(e: CastEvent, ability: AbilityDef | null, own: Own): void {
    if (ability === null) return;
    let heals = false;
    for (const aim of e.aims) {
      const step = ability.steps[aim.step];
      if (aim.side !== 'ally' || step === undefined || !('effects' in step) || !step.effects.some((f) => f.kind === 'heal')) continue;
      heals = true;
      for (let i = 0; i < aim.units.length; i++) {
        const { unit, landTick } = aim.units[i]!;
        const start = Math.max(e.tick, landTick - ticks(HEAL_LOOKS.ribbon.lead));
        own(this.ribbons, { start, end: landTick + ticks(HEAL_LOOKS.ribbon.tail), unit: e.unit, target: unit, land: landTick, side: i % 2 === 0 ? 1 : -1 }, landTick, start);
      }
    }
    if (heals) own(this.circles, { start: e.tick, end: e.releaseTick + ticks(HEAL_LOOKS.circle.fade), unit: e.unit, release: e.releaseTick, dropped: null }, Infinity, e.releaseTick);
  }

  /**
   * A `heal` event, `reached` when it is a cast's landing: a bloom on the unit if a ribbon of the
   * healer's was coming to it then, as one of its ability's heals. Whether it blooms.
   */
  heal(e: HealEvent, reached: boolean): boolean {
    if (!reached || e.gift !== null) return false;
    if (!this.ribbons.some((r) => r.unit === e.source && r.target === e.target && r.land === e.tick)) return false;
    this.blooms.push({ start: e.tick, end: e.tick + ticks(HEAL_LOOKS.bloom.seconds), unit: e.target, amount: e.amount, seed: this.seeds++ });
    return true;
  }

  /** Whether a heal bloomed on `unit` on `tick`, so its landing needs no glow of its own. */
  bloomed(unit: number, tick: number): boolean {
    return this.blooms.some((b) => b.unit === unit && b.start === tick);
  }

  /** Drops the marks that have ended by `time`. */
  prune(time: number, still: boolean): void {
    this.still = still;
    for (let i = 0; i < this.lists.length; i++) prune(this.lists[i]!, time);
  }

  /**
   * How strong a healer's circle is at `time`: growing in through the wind-up, then fading after the
   * release, or as an interrupt drops it.
   */
  circleStrength(circle: HealCircle, time: number): number {
    if (time < circle.start || time >= circle.end) return 0;
    const fade = ticks(HEAL_LOOKS.circle.fade);
    let k = time < circle.release ? smooth((time - circle.start) / Math.max(1, circle.release - circle.start)) : 1 - smooth((time - circle.release) / fade);
    if (circle.dropped !== null) k *= 1 - clamp01((time - circle.dropped) / Math.max(1, circle.end - circle.dropped));
    return k;
  }

  /** Where a ribbon's tail and head are at `time`: the head leaving the hand and arriving as the heal lands, the tail following it in. */
  ribbonInto(out: RibbonState, ribbon: HealRibbon, time: number): RibbonState {
    const { tail } = HEAL_LOOKS.ribbon;
    out.head = smooth((time - ribbon.start) / Math.max(1, ribbon.land - ribbon.start));
    out.tail = smooth((time - (ribbon.land - 0.3 * (ribbon.land - ribbon.start))) / ticks(tail));
    return out;
  }

  /** How strong a bloom is at `time`, from 0 to 1: in fast, held, out slowly. */
  bloomStrength(bloom: HealBloom, time: number): number {
    const { in: rise, out } = HEAL_LOOKS.bloom;
    const age = time - bloom.start;
    if (age < 0 || time >= bloom.end) return 0;
    return Math.min(clamp01(age / ticks(rise)), clamp01((bloom.end - time) / ticks(out)));
  }

  /** The part of a unit's heals its health bar doesn't show yet at `time`: all of each as it lands, less and less as the bar fills. */
  healHeld(unit: number, time: number): number {
    const fill = ticks(HEAL_LOOKS.bar.fill);
    let held = 0;
    for (let i = 0; i < this.blooms.length; i++) {
      const b = this.blooms[i]!;
      const age = time - b.start;
      if (b.unit !== unit || age < 0 || age >= fill) continue;
      held += b.amount * (1 - easeOut(age / fill));
    }
    return held;
  }

  /** The part of the unit's latest heal that glows on its bar at `time`, as it fills and fades, into `out`. */
  healedInto(out: HealedGlow, unit: number, time: number): HealedGlow {
    const span = ticks(HEAL_LOOKS.bar.glow);
    out.amount = 0;
    out.strength = 0;
    for (let i = this.blooms.length - 1; i >= 0; i--) {
      const b = this.blooms[i]!;
      const age = time - b.start;
      if (b.unit !== unit || age < 0 || age >= span) continue;
      out.amount = b.amount;
      out.strength = Math.min(1, age / 1.5) * (1 - smooth((age - 0.3 * span) / (0.7 * span)));
      break;
    }
    return out;
  }
}
