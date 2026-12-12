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
  readonly unitId: FighterId;
  readonly star: Star;
  readonly col: number;
  readonly row: number;
  readonly items: readonly ItemId[];
  readonly ring?: number;
}

export interface CombatInput {
  readonly seed: number;
  readonly stage: number;
  readonly teams: { readonly [T in Team]: readonly PlacedUnit[] };
  readonly gifts?: { readonly [T in Team]: readonly GiftId[] };
  readonly oneRingCorruption?: number;
  readonly pits?: { readonly [T in Team]: number };
}

export interface Survivor {
  readonly unitId: FighterId;
  readonly star: Star;
}

export interface CombatResult {
  readonly outcome: Outcome;
  readonly survivors: { readonly [T in Team]: readonly Survivor[] };
  readonly finalTick: number;
  readonly events: readonly CombatEvent[];
}

export interface UnitState {
  readonly id: number;
  readonly unitId: FighterId | SummonId;
  readonly team: Team;
  readonly origin: OriginId | null;
  readonly star: Star;
  readonly summon: boolean;
  readonly slot: number;
  readonly hex: Hex;
  readonly target: number | null;
  readonly alive: boolean;
  readonly health: number;
  readonly mana: number;
  readonly base: BaseStats;
  readonly stats: Stats;
  readonly statuses: StatusState;
  readonly items: readonly ItemId[];
  readonly ring: number | null;
  readonly shrugs: number;
  readonly taunter: number | null;
}

export type StatusEffect =
  | Exclude<Extract<Effect, { readonly kind: StatusKind }>, { readonly kind: 'buff' | 'grace' | 'poison' }>
  | (Extract<Effect, { readonly kind: 'buff' }> & { readonly seconds: number });

export interface CombatState {
  readonly units: readonly UnitState[];
}

export interface Combat {
  readonly tick: number;
  readonly state: CombatState;
  readonly events: readonly CombatEvent[];
  step(): CombatEvent[];
  isOver(): boolean;
  result(): CombatResult;
}
