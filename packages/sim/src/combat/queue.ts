// What a cast sets up at the cast tick and the fight's queue of what is due on a later tick, with
// the timings they are measured in (docs/sim-spec.md sections 6.4 and 10.6).

import { ABILITIES, ATTACKS, MOVEMENT, TICKS_PER_SECOND } from '../data/rules.js';
import type { AbilityStep, DamageType, Effect, Selector } from '../data/units.js';
import type { Hex } from '../hex.js';
import type { CastAim, DashEvent } from './events.js';
import type { Unit } from './fighters.js';
import { toTicks } from './time.js';

/** How long the caster stays busy once its part of a cast is done (section 10.6). */
export const RECOVERY_TICKS = toTicks(ABILITIES.recoverySeconds);

/** How long a lobbed ability flies, whatever the distance (section 10.6). */
export const LOB_TICKS = toTicks(ABILITIES.lobSeconds);

/** Ticks between the hits of a multi-hit ability (section 10.6). */
export const HIT_GAP_TICKS = toTicks(ABILITIES.multiHitSeconds);

/** How long after a melee attack fires its blow lands (section 9). */
export const MELEE_HIT_TICKS = toTicks(ATTACKS.meleeHitSeconds);

/** How long a Burglar or Rider stays busy after its leap or flank charge arrives (section 12.3). */
export const DASH_RECOVERY_TICKS = toTicks(MOVEMENT.dashRecoverySeconds);

/** Ticks for a projectile, a ranged attack's or an ability's, to fly `hexes` (sections 9 and 10.6). */
export function flightTicks(hexes: number): number {
  return Math.ceil((hexes * TICKS_PER_SECOND) / ATTACKS.projectileHexesPerSecond);
}

/** Ticks for a dash, leap or charge to cover `hexes` (section 10.4). */
export function dashTicks(hexes: number): number {
  return Math.ceil((hexes * TICKS_PER_SECOND) / MOVEMENT.dashHexesPerSecond);
}

/**
 * A hex a cast's swap, throw or pull has claimed until its release (section 10.4): not free to any
 * unit but those in `freeTo`. It lapses at the release, when the cast is interrupted, or with its
 * caster's death.
 */
export interface Claim {
  readonly hex: Hex;
  readonly kind: 'swap' | 'throw' | 'pull';
  readonly caster: Unit;
  readonly freeTo: readonly Unit[];
}

/** One of a cast's projectiles or lobs: it lands only if it left, which needs the caster alive then (section 10.6). */
export interface Shot {
  loosed: boolean;
}

/** What one of a cast's steps locked, shared by its landings (section 10.6). */
export interface LockedStep {
  readonly selector: Selector;
  /** The step affects enemies, rather than the caster and its allies. */
  readonly enemy: boolean;
  /** For each hit, the units the step has reached, so it reaches each at most once. */
  readonly reached: Set<Unit>[];
  /** Locked units a hit has missed, or that have died: the hits after that do nothing to them. */
  readonly stopped: Set<Unit>;
  /** For a charge, the hex its line starts from, which its knockback pushes away from; null otherwise (section 10.4). */
  readonly pushFrom: Hex | null;
}

/** A step landing on some of what it locked, on one tick (section 10.6). */
export interface Landing {
  readonly caster: Unit;
  readonly step: LockedStep;
  /** The step's effects that land now: all but dashes with the first hit, only the damage and its heal with later ones. */
  readonly effects: readonly Effect[];
  /** Which hit of a multi-hit `damage` this is, from 0. */
  readonly hit: number;
  /** Locked units, reached if they are alive and, for enemies, targetable. */
  readonly units: readonly Unit[];
  /** Locked hexes, reaching the units of the step's side standing on them. */
  readonly hexes: readonly Hex[];
  /** A projectile or lob, which lands if it left; null for a strike, which lands if the caster is alive. */
  readonly shot: Shot | null;
}

/** What a step lands on one tick and hit, as a cast collects it. */
export interface LandingGroup {
  readonly tick: number;
  readonly hit: number;
  readonly shot: Shot | null;
  readonly effects: readonly Effect[];
  readonly units: Unit[];
  readonly hexes: Hex[];
}

/** A cast as it is set up (section 10.6, At the cast). */
export interface CastPlan {
  readonly release: number;
  /** Where the caster measures from: its hex, or where a dash or charge earlier in the cast will take it. */
  origin: Hex;
  /** When strikes land: the release, or the arrival of a dash earlier in the cast. */
  strikeTick: number;
  /** When the caster's part of the cast ends. */
  partEnd: number;
  /** The hex a throw earlier in the cast chose to land its unit on, for `area` around `throwLanding` (section 10.4). */
  throwLanding: Hex | null;
  /** The dash's departure, the swap's setting off, the throw's lift, the pull's setting off and the projectiles leaving, which go into the queue before the landings. */
  readonly goes: QueueEntry[];
  readonly landings: QueueEntry[];
  readonly aims: CastAim[];
  /** The cast's dash or charge, emitted right after the `cast` event. */
  readonly dashes: DashEvent[];
}

/** A cast whose release hasn't come yet, which a stun can interrupt (section 10.6, Interrupts). */
export interface WindUp {
  readonly castTick: number;
  readonly release: number;
  /** Everything of the cast in the queue, all due on the release or later. */
  readonly entries: ReadonlySet<QueueEntry>;
}

/** Something due on a later tick (section 6.4, step 2). */
export type QueueEntry =
  /** A ranged basic attack on its way. */
  | { readonly kind: 'projectile'; readonly dueTick: number; readonly source: Unit; readonly target: Unit; readonly damagePct: number }
  /** A melee basic attack's blow (section 9). */
  | { readonly kind: 'blow'; readonly dueTick: number; readonly source: Unit; readonly target: Unit; readonly damagePct: number }
  /** A cast's dash or charge sets off at the release, if the caster is alive (section 10.6). */
  | { readonly kind: 'depart'; readonly dueTick: number; readonly unit: Unit; readonly to: Hex }
  /** A cast's swap sets off at the release, if the caster and the ally are alive (section 10.6, Swaps). */
  | {
      readonly kind: 'swap';
      readonly dueTick: number;
      readonly caster: Unit;
      readonly ally: Unit;
      /** The ally's hex at the cast, which the caster claimed. */
      readonly to: Hex;
      /** The caster's hex at the cast, held for the ally. */
      readonly back: Hex;
      readonly arriveTick: number;
      readonly claims: readonly Claim[];
    }
  /** A throw lifts its unit, or a pull drags it, at the release, if it still can (section 10.6, Throws and Pulls). */
  | {
      readonly kind: 'lift';
      readonly dueTick: number;
      /** The displacement it is, for its `displace` or `shrug` event. */
      readonly how: 'throw' | 'pull';
      readonly caster: Unit;
      /** The unit the step locked, if any. */
      readonly unit: Unit | null;
      readonly to: Hex;
      /** The claim on the landing hex or the pull's destination; null if none was made (no unit, a Large one, or no free hex). */
      readonly claim: Claim | null;
      readonly arriveTick: number;
    }
  /** A cast's projectile or lob leaves, if the caster is alive (section 10.6). */
  | { readonly kind: 'loose'; readonly dueTick: number; readonly caster: Unit; readonly shot: Shot }
  /** A cast's step lands (section 10.6). */
  | { readonly kind: 'landing'; readonly dueTick: number; readonly landing: Landing }
  /** Athelas heals at the release (section 12.4). */
  | { readonly kind: 'athelas'; readonly dueTick: number; readonly caster: Unit }
  /** Growing power at the release of an Istari's cast (section 12.3). */
  | { readonly kind: 'growing'; readonly dueTick: number; readonly caster: Unit }
  /** Feeding the carry at the release of a Sage's cast (section 12.3). */
  | { readonly kind: 'feed'; readonly dueTick: number; readonly caster: Unit }
  /** Ability steps after a delay. */
  | { readonly kind: 'delayed'; readonly dueTick: number; readonly caster: Unit; readonly steps: readonly AbilityStep[] }
  /** A Rider's flank charge damage, when it arrives (section 12.3). */
  | { readonly kind: 'flank'; readonly dueTick: number; readonly source: Unit; readonly target: Unit; readonly damage: number }
  /** One second's damage of a poison, `value` as it was worked out when the poison landed (section 10.6, Poisons). */
  | { readonly kind: 'poison'; readonly dueTick: number; readonly source: Unit; readonly target: Unit; readonly value: number; readonly damageType: DamageType };
