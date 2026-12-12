import { ABILITIES, ATTACKS, MOVEMENT, TICKS_PER_SECOND } from '../data/rules.js';
import type { AbilityStep, DamageType, Effect, Selector } from '../data/units.js';
import type { Hex } from '../hex.js';
import type { CastAim, DashEvent } from './events.js';
import type { Unit } from './fighters.js';
import { toTicks } from './time.js';

export const RECOVERY_TICKS = toTicks(ABILITIES.recoverySeconds);

export const LOB_TICKS = toTicks(ABILITIES.lobSeconds);

export const HIT_GAP_TICKS = toTicks(ABILITIES.multiHitSeconds);

export const MELEE_HIT_TICKS = toTicks(ATTACKS.meleeHitSeconds);

export const DASH_RECOVERY_TICKS = toTicks(MOVEMENT.dashRecoverySeconds);

export function flightTicks(hexes: number): number {
  return Math.ceil((hexes * TICKS_PER_SECOND) / ATTACKS.projectileHexesPerSecond);
}

export function dashTicks(hexes: number): number {
  return Math.ceil((hexes * TICKS_PER_SECOND) / MOVEMENT.dashHexesPerSecond);
}

export interface Claim {
  readonly hex: Hex;
  readonly kind: 'swap' | 'throw' | 'pull';
  readonly caster: Unit;
  readonly freeTo: readonly Unit[];
}

export interface Shot {
  loosed: boolean;
}

export interface LockedStep {
  readonly selector: Selector;
  readonly enemy: boolean;
  readonly reached: Set<Unit>[];
  readonly stopped: Set<Unit>;
  readonly pushFrom: Hex | null;
}

export interface Landing {
  readonly caster: Unit;
  readonly step: LockedStep;
  readonly effects: readonly Effect[];
  readonly hit: number;
  readonly units: readonly Unit[];
  readonly hexes: readonly Hex[];
  readonly shot: Shot | null;
}

export interface LandingGroup {
  readonly tick: number;
  readonly hit: number;
  readonly shot: Shot | null;
  readonly effects: readonly Effect[];
  readonly units: Unit[];
  readonly hexes: Hex[];
}

export interface CastPlan {
  readonly release: number;
  origin: Hex;
  strikeTick: number;
  partEnd: number;
  throwLanding: Hex | null;
  readonly goes: QueueEntry[];
  readonly landings: QueueEntry[];
  readonly aims: CastAim[];
  readonly dashes: DashEvent[];
}

export interface WindUp {
  readonly castTick: number;
  readonly release: number;
  readonly entries: ReadonlySet<QueueEntry>;
}

export type QueueEntry =
  | { readonly kind: 'projectile'; readonly dueTick: number; readonly source: Unit; readonly target: Unit; readonly damagePct: number }
  | { readonly kind: 'blow'; readonly dueTick: number; readonly source: Unit; readonly target: Unit; readonly damagePct: number }
  | { readonly kind: 'depart'; readonly dueTick: number; readonly unit: Unit; readonly to: Hex }
  | {
      readonly kind: 'swap';
      readonly dueTick: number;
      readonly caster: Unit;
      readonly ally: Unit;
      readonly to: Hex;
      readonly back: Hex;
      readonly arriveTick: number;
      readonly claims: readonly Claim[];
    }
  | {
      readonly kind: 'lift';
      readonly dueTick: number;
      readonly how: 'throw' | 'pull';
      readonly caster: Unit;
      readonly unit: Unit | null;
      readonly to: Hex;
      readonly claim: Claim | null;
      readonly arriveTick: number;
    }
  | { readonly kind: 'loose'; readonly dueTick: number; readonly caster: Unit; readonly shot: Shot }
  | { readonly kind: 'landing'; readonly dueTick: number; readonly landing: Landing }
  | { readonly kind: 'athelas'; readonly dueTick: number; readonly caster: Unit }
  | { readonly kind: 'growing'; readonly dueTick: number; readonly caster: Unit }
  | { readonly kind: 'feed'; readonly dueTick: number; readonly caster: Unit }
  | { readonly kind: 'delayed'; readonly dueTick: number; readonly caster: Unit; readonly steps: readonly AbilityStep[] }
  | { readonly kind: 'flank'; readonly dueTick: number; readonly source: Unit; readonly target: Unit; readonly damage: number }
  | { readonly kind: 'poison'; readonly dueTick: number; readonly source: Unit; readonly target: Unit; readonly value: number; readonly damageType: DamageType };
