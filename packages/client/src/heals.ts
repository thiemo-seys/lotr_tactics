import { TICKS_PER_SECOND, type AbilityDef, type CastEvent, type HealEvent } from '@lotr-tactics/sim';
import { clamp01, easeOut, smooth } from './easing.js';
import type { Droppable, Timed } from './effect-types.js';
import { HEAL_LOOKS } from './heal-looks.js';
import { prune } from './timed.js';

const T = TICKS_PER_SECOND;
const ticks = (seconds: number): number => seconds * T;

export interface HealCircle extends Droppable {
  readonly unit: number;
  readonly release: number;
}

export interface HealRibbon extends Timed {
  readonly unit: number;
  readonly target: number;
  readonly land: number;
  readonly side: number;
}

export interface HealBloom extends Timed {
  readonly unit: number;
  readonly amount: number;
  readonly seed: number;
}

export interface RibbonState {
  tail: number;
  head: number;
}

export interface HealedGlow {
  amount: number;
  strength: number;
}

type Own = <E extends Timed>(list: E[], effect: E, needs: number, comes: number) => void;

export class Heals {
  still = false;
  readonly circles: HealCircle[] = [];
  readonly ribbons: HealRibbon[] = [];
  readonly blooms: HealBloom[] = [];
  private readonly lists: readonly Timed[][] = [this.circles, this.ribbons, this.blooms];
  private seeds = 0;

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

  heal(e: HealEvent, reached: boolean): boolean {
    if (!reached || e.gift !== null) return false;
    if (!this.ribbons.some((r) => r.unit === e.source && r.target === e.target && r.land === e.tick)) return false;
    this.blooms.push({ start: e.tick, end: e.tick + ticks(HEAL_LOOKS.bloom.seconds), unit: e.target, amount: e.amount, seed: this.seeds++ });
    return true;
  }

  bloomed(unit: number, tick: number): boolean {
    return this.blooms.some((b) => b.unit === unit && b.start === tick);
  }

  prune(time: number, still: boolean): void {
    this.still = still;
    for (let i = 0; i < this.lists.length; i++) prune(this.lists[i]!, time);
  }

  circleStrength(circle: HealCircle, time: number): number {
    if (time < circle.start || time >= circle.end) return 0;
    const fade = ticks(HEAL_LOOKS.circle.fade);
    let k = time < circle.release ? smooth((time - circle.start) / Math.max(1, circle.release - circle.start)) : 1 - smooth((time - circle.release) / fade);
    if (circle.dropped !== null) k *= 1 - clamp01((time - circle.dropped) / Math.max(1, circle.end - circle.dropped));
    return k;
  }

  ribbonInto(out: RibbonState, ribbon: HealRibbon, time: number): RibbonState {
    const { tail } = HEAL_LOOKS.ribbon;
    out.head = smooth((time - ribbon.start) / Math.max(1, ribbon.land - ribbon.start));
    out.tail = smooth((time - (ribbon.land - 0.3 * (ribbon.land - ribbon.start))) / ticks(tail));
    return out;
  }

  bloomStrength(bloom: HealBloom, time: number): number {
    const { in: rise, out } = HEAL_LOOKS.bloom;
    const age = time - bloom.start;
    if (age < 0 || time >= bloom.end) return 0;
    return Math.min(clamp01(age / ticks(rise)), clamp01((bloom.end - time) / ticks(out)));
  }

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
