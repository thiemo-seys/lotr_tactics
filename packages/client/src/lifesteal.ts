import { TICKS_PER_SECOND, itemEffects, type AbilityStep, type CombatEvent } from '@lotr-tactics/sim';
import { abilityOf } from './ability-looks.js';
import { clamp01, easeOut, kick, smooth } from './easing.js';
import type { Timed } from './effect-types.js';
import { LIFESTEAL_LOOKS } from './lifesteal-looks.js';
import type { Playback } from './playback.js';
import { prune } from './timed.js';

const T = TICKS_PER_SECOND;
const ticks = (seconds: number): number => seconds * T;

export interface Sip extends Timed {
  readonly unit: number;
  readonly from: number;
  readonly amount: number;
  readonly arrive: number;
  readonly bite: boolean;
  readonly side: number;
  readonly seed: number;
}

export interface Hunger extends Timed {
  readonly unit: number;
  readonly arrivals: number[];
}

export interface SipState {
  tail: number;
  head: number;
}

export interface HungerState {
  strength: number;
  fed: number;
  pulse: number;
}

const ABILITY = 1;
const ITEM = 2;

export class Lifesteal {
  still = false;
  readonly sips: Sip[] = [];
  readonly hungers: Hunger[] = [];
  private readonly lists: readonly Timed[][] = [this.sips, this.hungers];
  private readonly dealtTick: number[] = [];
  private readonly dealtTo: number[] = [];
  private readonly dealtByAbility: boolean[] = [];
  private readonly bitTick: number[] = [];
  private readonly drinks: number[] = [];
  private read = 0;
  private seeds = 0;

  constructor(readonly playback: Playback) {}

  update(still: boolean): void {
    this.still = still;
    const { events } = this.playback.combat;
    for (; this.read < events.length; this.read++) this.record(events[this.read]!);
    const time = this.playback.time;
    for (let i = 0; i < this.lists.length; i++) prune(this.lists[i]!, time);
  }

  bit(unit: number, tick: number): boolean {
    return this.sips.some((s) => s.unit === unit && s.start === tick && s.bite);
  }

  sipInto(out: SipState, sip: Sip, time: number): SipState {
    const travel = Math.max(1, sip.arrive - sip.start);
    out.head = smooth((time - sip.start) / travel);
    out.tail = smooth((time - sip.start - 0.3 * travel) / ticks(LIFESTEAL_LOOKS.ribbon.tail));
    return out;
  }

  hungerInto(out: HungerState, hunger: Hunger, time: number): HungerState {
    const { in: rise, out: fall, bites } = LIFESTEAL_LOOKS.hunger;
    out.strength = time < hunger.start || time >= hunger.end ? 0 : Math.min(clamp01((time - hunger.start) / ticks(rise)), clamp01((hunger.end - time) / ticks(fall)));
    let arrived = 0;
    let pulse = 0;
    for (let i = 0; i < hunger.arrivals.length; i++) {
      const age = (time - hunger.arrivals[i]!) / T;
      if (age < 0) continue;
      arrived++;
      pulse += kick(age, 0.3, 0.12);
    }
    out.fed = Math.min(1, arrived / bites);
    out.pulse = pulse;
    return out;
  }

  healHeld(unit: number, time: number): number {
    const fill = ticks(LIFESTEAL_LOOKS.ribbon.fill);
    let held = 0;
    for (let i = 0; i < this.sips.length; i++) {
      const sip = this.sips[i]!;
      if (sip.unit !== unit || time < sip.start) continue;
      held += sip.amount * (1 - easeOut((time - sip.arrive) / fill));
    }
    return held;
  }

  private record(e: CombatEvent): void {
    if (e.type === 'damage') {
      this.dealtTick[e.source] = e.tick;
      this.dealtTo[e.source] = e.target;
      this.dealtByAbility[e.source] = e.kind === 'ability';
      return;
    }
    if (e.type !== 'heal' || e.source !== e.target || e.gift !== null || this.dealtTick[e.source] !== e.tick) return;
    const unit = e.source;
    const from = this.dealtTo[unit]!;
    const drinks = this.drinksOf(unit);
    const bite = this.dealtByAbility[unit]! && (drinks & ABILITY) !== 0 && this.bitTick[unit] !== e.tick;
    if (from === unit || (!bite && (drinks & ITEM) === 0)) return;
    const { travel, tail } = LIFESTEAL_LOOKS.ribbon;
    const arrive = e.tick + ticks(travel);
    const seed = this.seeds++;
    this.sips.push({ start: e.tick, end: arrive + ticks(Math.max(tail, 0.4)), unit, from, amount: e.amount, arrive, bite, side: seed % 2 === 0 ? 1 : -1, seed });
    if (!bite) return;
    this.bitTick[unit] = e.tick;
    const { linger } = LIFESTEAL_LOOKS.hunger;
    const hunger = this.hungers.find((h) => h.unit === unit && h.end > e.tick);
    if (hunger === undefined) this.hungers.push({ start: arrive - 2, end: arrive + ticks(linger), unit, arrivals: [arrive] });
    else {
      hunger.arrivals.push(arrive);
      hunger.end = arrive + ticks(linger);
    }
  }

  private drinksOf(unit: number): number {
    const known = this.drinks[unit];
    if (known !== undefined) return known;
    const state = this.playback.combat.state.units[unit];
    let drinks = 0;
    if (state !== undefined) {
      const ability = abilityOf(state.unitId);
      if (ability !== null && drinksFrom(ability.steps)) drinks |= ABILITY;
      if (itemEffects(state.items, null).some(({ effect }) => effect.kind === 'healOnDamage')) drinks |= ITEM;
    }
    this.drinks[unit] = drinks;
    return drinks;
  }
}

function drinksFrom(steps: readonly AbilityStep[]): boolean {
  return steps.some((s) => ('effects' in s ? s.effects.some((f) => f.kind === 'healFromDamage') : drinksFrom(s.steps)));
}
