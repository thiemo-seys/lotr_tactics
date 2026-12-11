// Lifesteal in a fight (docs/viewer-spec.md section 5, Lifesteal): each hit that heals the unit that
// dealt it, Gollum's My precious and anything Glamdring's holder deals, as a ribbon of light from the
// unit struck to the drinker, with its health bar holding the heal back until the ribbon arrives,
// then filling; and for an ability that heals from its damage, its bites and the hunger, the gold
// ring at the drinker's feet. Effects (effects.ts) keeps one and has it read the fight's events
// before it settles a tick's landings, so a bite's arrival takes the place of the glow its drinker
// would get as an ally the ability reached. The sim emits lifesteal as a `heal` from the unit to
// itself right after its `damage` event, with only a death between (sim-spec section 12.4). Each mark
// is a function of display time, and on frames between ticks this allocates nothing. No Three.js and
// no DOM, so it can be tested.

import { TICKS_PER_SECOND, itemEffects, type AbilityStep, type CombatEvent } from '@lotr-tactics/sim';
import { abilityOf } from './ability-looks.js';
import { clamp01, easeOut, kick, smooth } from './easing.js';
import type { Timed } from './effect-types.js';
import { LIFESTEAL_LOOKS } from './lifesteal-looks.js';
import type { Playback } from './playback.js';
import { prune } from './timed.js';

const T = TICKS_PER_SECOND;
const ticks = (seconds: number): number => seconds * T;

/** A hit's Health on its way from the unit struck to the unit that drinks it. */
export interface Sip extends Timed {
  /** The drinker. */
  readonly unit: number;
  /** The unit struck. */
  readonly from: number;
  readonly amount: number;
  /** When it reaches the drinker. */
  readonly arrive: number;
  /** Whether it is an ability's bite, with the hunger's shards and lights, rather than an item's. */
  readonly bite: boolean;
  /** Which way it swings out: 1 or −1, each of the drinker's in turn. */
  readonly side: number;
  readonly seed: number;
}

/** The gold ring at a drinker's feet, from its ability's first bite until a while after its last. */
export interface Hunger extends Timed {
  readonly unit: number;
  /** The ticks its bites arrive. */
  readonly arrivals: number[];
}

/** A sip's ribbon at a moment: where along it its tail and head are, from 0 at the unit struck to 1 at the drinker. */
export interface SipState {
  tail: number;
  head: number;
}

/** The hunger's ring at a moment. */
export interface HungerState {
  /** How strong it is, from 0 to 1, coming in and going. */
  strength: number;
  /** How fed it is, from 0 to 1, by the bites that have arrived. */
  fed: number;
  /** How much it swells as bites arrive: about 1 just after one. */
  pulse: number;
}

/** Whether a unit can drink: its ability heals it from its damage, or it holds an item that does. */
const ABILITY = 1;
const ITEM = 2;

export class Lifesteal {
  /** Reduced motion: no ribbon's flight, shards or sparks, and the ring holds still; the glows, lights, ring and bar stay. */
  still = false;
  readonly sips: Sip[] = [];
  readonly hungers: Hunger[] = [];
  private readonly lists: readonly Timed[][] = [this.sips, this.hungers];
  /** Each unit's last `damage` event dealt: its tick, the unit struck and whether it was its ability's, by unit id. */
  private readonly dealtTick: number[] = [];
  private readonly dealtTo: number[] = [];
  private readonly dealtByAbility: boolean[] = [];
  /** The tick of each unit's last bite, by unit id. */
  private readonly bitTick: number[] = [];
  /** Whether each unit can drink, ABILITY and ITEM, worked out as first asked, by unit id. */
  private readonly drinks: number[] = [];
  private read = 0;
  private seeds = 0;

  constructor(readonly playback: Playback) {}

  /** Reads the events of the ticks processed since the last call, and drops the marks that have ended. */
  update(still: boolean): void {
    this.still = still;
    const { events } = this.playback.combat;
    for (; this.read < events.length; this.read++) this.record(events[this.read]!);
    const time = this.playback.time;
    for (let i = 0; i < this.lists.length; i++) prune(this.lists[i]!, time);
  }

  /** Whether `unit` drank a bite of its ability on `tick`, so that landing needs no glow on it. */
  bit(unit: number, tick: number): boolean {
    return this.sips.some((s) => s.unit === unit && s.start === tick && s.bite);
  }

  /** Where a sip's ribbon is at `time`: its head leaving the unit struck as the hit lands and reaching the drinker, its tail following. */
  sipInto(out: SipState, sip: Sip, time: number): SipState {
    const travel = Math.max(1, sip.arrive - sip.start);
    out.head = smooth((time - sip.start) / travel);
    out.tail = smooth((time - sip.start - 0.3 * travel) / ticks(LIFESTEAL_LOOKS.ribbon.tail));
    return out;
  }

  /** The hunger's ring at `time`. */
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

  /** The part of a unit's lifesteal its health bar doesn't show yet at `time`: all of each sip until it arrives, then less and less as the bar fills. */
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
    // A heal from the unit to itself on the tick it dealt damage, after it, from what it can drink.
    if (e.type !== 'heal' || e.source !== e.target || e.gift !== null || this.dealtTick[e.source] !== e.tick) return;
    const unit = e.source;
    const from = this.dealtTo[unit]!;
    const drinks = this.drinksOf(unit);
    // An ability's hit heals once from the ability; a second heal on it, Glamdring's, is an item's sip.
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

  /** Whether a unit can drink, by its ability's steps and its items, as the fight holds them. */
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

/** Whether any of these steps, or the steps they delay, heals the caster from its damage. */
function drinksFrom(steps: readonly AbilityStep[]): boolean {
  return steps.some((s) => ('effects' in s ? s.effects.some((f) => f.kind === 'healFromDamage') : drinksFrom(s.steps)));
}
