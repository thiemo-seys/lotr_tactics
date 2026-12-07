// The fight's input, its result and what it shows of itself while it runs (docs/sim-spec.md
// sections 13 and 14). combat.ts exports these too.

import type { GiftId } from '../data/gifts.js';
import type { ItemId } from '../data/items.js';
import type { FighterId } from '../data/monsters.js';
import type { OriginId } from '../data/traits.js';
import type { Effect, SummonId } from '../data/units.js';
import type { Hex } from '../hex.js';
import type { Star, Team } from '../types.js';
import type { CombatEvent, Outcome } from './events.js';
import type { BaseStats, Stats } from './stats.js';
import type { StatusKind, StatusState } from './statuses.js';

export interface PlacedUnit {
  /** A unit, or a PvE monster (always 1★). */
  readonly unitId: FighterId;
  readonly star: Star;
  /** 0–6 from left to right, in the team's own perspective. */
  readonly col: number;
  /** 0 is the back row and 3 the front row, in the team's own perspective. */
  readonly row: number;
  /** Up to 3 components or combined items (section 12.4). Monsters carry none. */
  readonly items: readonly ItemId[];
  /** Set on the One Ring's bearer: the Ring's Corruption, 0–9 (section 12.6). */
  readonly ring?: number;
}

export interface CombatInput {
  /** 32-bit integer. */
  readonly seed: number;
  /** The round's stage, from 1. Orc grunts get stronger each stage. */
  readonly stage: number;
  readonly teams: { readonly [T in Team]: readonly PlacedUnit[] };
  /** Each team's Gifts of Lothlórien (section 12.5). None if left out. */
  readonly gifts?: { readonly [T in Team]: readonly GiftId[] };
  /** The One Ring's Corruption, 0–9, while a player holds it. It strengthens the Nine (section 12.7). */
  readonly oneRingCorruption?: number;
  /** Each team's breeding pits stacks, whole numbers from 0, as the game layer raised them (section 12.3). 0 if left out. */
  readonly pits?: { readonly [T in Team]: number };
}

export interface Survivor {
  readonly unitId: FighterId;
  readonly star: Star;
}

export interface CombatResult {
  readonly outcome: Outcome;
  /** Living non-summon units, in slot order. The round system uses these for player damage. */
  readonly survivors: { readonly [T in Team]: readonly Survivor[] };
  readonly finalTick: number;
  readonly events: readonly CombatEvent[];
}

export interface UnitState {
  readonly id: number;
  readonly unitId: FighterId | SummonId;
  readonly team: Team;
  /** Null for monsters. */
  readonly origin: OriginId | null;
  readonly star: Star;
  readonly summon: boolean;
  readonly slot: number;
  /** Board coordinates. Set to the destination as soon as a step starts, or a dash or charge sets off. */
  readonly hex: Hex;
  /** The id of the unit's target, if it has one. */
  readonly target: number | null;
  readonly alive: boolean;
  readonly health: number;
  readonly mana: number;
  /** Stats before traits, buffs and statuses. */
  readonly base: BaseStats;
  /** Current stats. */
  readonly stats: Stats;
  readonly statuses: StatusState;
  /** Empty for summons and monsters. */
  readonly items: readonly ItemId[];
  /** The One Ring's Corruption on its bearer; null for every other unit. */
  readonly ring: number | null;
  /** The control effects a Hobbit's stout heart can still shrug off (section 12.3); 0 for every other unit. */
  readonly shrugs: number;
  /** The id of the unit that taunts it, while a taunt holds; null otherwise (section 12.1, Taunt). */
  readonly taunter: number | null;
}

/**
 * An ability effect that puts a status on a unit (section 12.1), for a time: a buff with no `seconds`
 * lasts the fight, and isn't one. Grace, which holds a heal from its caster, is given by grace.ts, and
 * a poison, which holds its damage and brings Wounded, by poison.ts.
 */
export type StatusEffect =
  | Exclude<Extract<Effect, { readonly kind: StatusKind }>, { readonly kind: 'buff' | 'grace' | 'poison' }>
  | (Extract<Effect, { readonly kind: 'buff' }> & { readonly seconds: number });

/** Read-only view of the fight for the renderer. */
export interface CombatState {
  /** Every unit that has been in the fight, including dead ones, in id order. */
  readonly units: readonly UnitState[];
}

export interface Combat {
  /** The last tick processed. Creating a combat processes tick 0. */
  readonly tick: number;
  readonly state: CombatState;
  /** Every event so far, including tick 0's. */
  readonly events: readonly CombatEvent[];
  /** Processes the next tick and returns its events. Throws once the fight is over. */
  step(): CombatEvent[];
  isOver(): boolean;
  /** Throws until the fight is over. */
  result(): CombatResult;
}
