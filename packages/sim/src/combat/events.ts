import type { GiftId } from '../data/gifts.js';
import type { FighterId } from '../data/monsters.js';
import type { BuffStat, DamageType, Selector, SummonId } from '../data/units.js';
import type { Hex } from '../hex.js';
import type { TraitId } from '../data/traits.js';
import type { Star, Team } from '../types.js';
import type { StatusKind } from './statuses.js';

export type Outcome = Team | 'draw';

export interface SpawnEvent {
  readonly type: 'spawn';
  readonly tick: number;
  readonly unit: number;
  readonly unitId: FighterId | SummonId;
  readonly team: Team;
  readonly hex: Hex;
  readonly star: Star;
  readonly summon: boolean;
  readonly owner: number | null;
}

export interface MoveEvent {
  readonly type: 'move';
  readonly tick: number;
  readonly unit: number;
  readonly from: Hex;
  readonly to: Hex;
  readonly arriveTick: number;
}

export interface DashEvent {
  readonly type: 'dash';
  readonly tick: number;
  readonly unit: number;
  readonly from: Hex;
  readonly to: Hex;
  readonly departTick: number;
  readonly arriveTick: number;
  readonly kind: 'ability' | 'slide' | 'leap' | 'flank';
}

export interface DisplaceEvent {
  readonly type: 'displace';
  readonly tick: number;
  readonly unit: number;
  readonly source: number;
  readonly kind: 'knockback' | 'swap' | 'throw' | 'pull';
  readonly path: readonly Hex[];
  readonly departTick: number;
  readonly arriveTick: number;
}

export interface AttackEvent {
  readonly type: 'attack';
  readonly tick: number;
  readonly unit: number;
  readonly target: number;
  readonly ranged: boolean;
  readonly hitTick: number;
}

export interface DodgeEvent {
  readonly type: 'dodge';
  readonly tick: number;
  readonly unit: number;
  readonly source: number;
}

export interface DamageEvent {
  readonly type: 'damage';
  readonly tick: number;
  readonly source: number;
  readonly target: number;
  readonly amount: number;
  readonly absorbed: number;
  readonly damageType: DamageType;
  readonly crit: boolean;
  readonly kind: 'attack' | 'ability' | 'trait' | 'item';
  readonly savedBy: number | null;
  readonly poison: boolean;
}

export interface HealEvent {
  readonly type: 'heal';
  readonly tick: number;
  readonly source: number;
  readonly target: number;
  readonly amount: number;
  readonly gift: GiftId | null;
}

export interface ShieldEvent {
  readonly type: 'shield';
  readonly tick: number;
  readonly source: number;
  readonly target: number;
  readonly amount: number;
  readonly expiresTick: number;
  readonly gift: GiftId | null;
}

export interface GiftEvent {
  readonly type: 'gift';
  readonly tick: number;
  readonly team: Team;
  readonly gift: GiftId;
  readonly units: readonly number[];
}

export interface AimUnit {
  readonly unit: number;
  readonly landTick: number;
}

export interface AimHex {
  readonly hex: Hex;
  readonly landTick: number;
}

export type AimDelivery = 'strike' | 'projectile' | 'lob' | 'dash' | 'charge' | 'slide' | 'throw' | 'pull';

export interface CastAim {
  readonly step: number;
  readonly select: Selector['kind'];
  readonly side: 'enemy' | 'ally';
  readonly delivery: AimDelivery;
  readonly units: readonly AimUnit[];
  readonly hexes: readonly AimHex[];
  readonly hits: number;
  readonly hitGap: number;
  readonly centre: Hex | null;
}

export interface CastEvent {
  readonly type: 'cast';
  readonly tick: number;
  readonly unit: number;
  readonly ability: string;
  readonly releaseTick: number;
  readonly readyTick: number;
  readonly aims: readonly CastAim[];
}

export interface InterruptEvent {
  readonly type: 'interrupt';
  readonly tick: number;
  readonly unit: number;
  readonly source: number;
  readonly castTick: number;
}

export interface StatusEvent {
  readonly type: 'status';
  readonly tick: number;
  readonly source: number;
  readonly target: number;
  readonly status: StatusKind;
  readonly stat: BuffStat | null;
  readonly value: number | null;
  readonly expiresTick: number | null;
  readonly trait: Extract<TraitId, 'rohan' | 'istari' | 'archer'> | null;
}

export interface ShrugEvent {
  readonly type: 'shrug';
  readonly tick: number;
  readonly unit: number;
  readonly source: number;
  readonly status: 'stun' | 'silence' | 'taunt' | 'knockback' | 'throw' | 'pull';
  readonly left: number;
}

export interface DrainEvent {
  readonly type: 'drain';
  readonly tick: number;
  readonly source: number;
  readonly target: number;
  readonly amount: number;
}

export interface FeedEvent {
  readonly type: 'feed';
  readonly tick: number;
  readonly unit: number;
  readonly target: number;
  readonly amount: number;
}

export interface PreyEvent {
  readonly type: 'prey';
  readonly tick: number;
  readonly team: Team;
  readonly unit: number;
}

export interface DeathEvent {
  readonly type: 'death';
  readonly tick: number;
  readonly unit: number;
  readonly executedBy: number | null;
}

export interface EndEvent {
  readonly type: 'end';
  readonly tick: number;
  readonly outcome: Outcome;
}

export type CombatEvent =
  | SpawnEvent
  | MoveEvent
  | DashEvent
  | DisplaceEvent
  | AttackEvent
  | DodgeEvent
  | DamageEvent
  | HealEvent
  | ShieldEvent
  | GiftEvent
  | CastEvent
  | InterruptEvent
  | StatusEvent
  | ShrugEvent
  | DrainEvent
  | FeedEvent
  | PreyEvent
  | DeathEvent
  | EndEvent;
