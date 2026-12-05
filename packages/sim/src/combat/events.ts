// Combat events (docs/sim-spec.md section 14). The renderer animates the fight from these.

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
  /** Board coordinates. */
  readonly hex: Hex;
  readonly star: Star;
  readonly summon: boolean;
  /** For a summon, the unit that made it: the Orc for trait grunts, the caster for an ability's. Null otherwise, and for the Eye's Nazgûl. */
  readonly owner: number | null;
}

/** A unit starts a step. It already occupies `to`; the renderer animates it until `arriveTick`. */
export interface MoveEvent {
  readonly type: 'move';
  readonly tick: number;
  readonly unit: number;
  readonly from: Hex;
  readonly to: Hex;
  readonly arriveTick: number;
}

/**
 * A dash, leap or charge, emitted when its destination is chosen and claimed (section 10.4): at the
 * cast for an ability's, right after the `cast` event; at tick 0 for a Burglar's leap; in its act for
 * a Rider's flank charge. The unit's hex becomes `to` on `departTick`, and it arrives on
 * `arriveTick`. If the caster dies before `departTick`, or its cast is interrupted
 * (`InterruptEvent`), it never sets off.
 */
export interface DashEvent {
  readonly type: 'dash';
  readonly tick: number;
  readonly unit: number;
  readonly from: Hex;
  readonly to: Hex;
  readonly departTick: number;
  readonly arriveTick: number;
  /** An ability's dash or charge, a Burglar's leap at tick 0, or a Rider's flank charge. */
  readonly kind: 'ability' | 'leap' | 'flank';
}

/**
 * A basic attack fires. A melee blow lands on `hitTick`, 7 ticks later, and a ranged attack's
 * projectile arrives then (section 9). One that is wasted emits nothing more; one that lands emits
 * its `dodge` or `damage` on `hitTick`.
 */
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
  /** The defender. */
  readonly unit: number;
  readonly source: number;
}

export interface DamageEvent {
  readonly type: 'damage';
  readonly tick: number;
  readonly source: number;
  readonly target: number;
  /** The final damage, including any part a shield absorbed. */
  readonly amount: number;
  readonly absorbed: number;
  readonly damageType: DamageType;
  readonly crit: boolean;
  readonly kind: 'attack' | 'ability' | 'trait' | 'item';
}

/** Health actually restored, never 0 (section 9.2). */
export interface HealEvent {
  readonly type: 'heal';
  readonly tick: number;
  readonly source: number;
  readonly target: number;
  readonly amount: number;
  /** The Gift that gave it, Hands of the King, or null (section 12.5, Gift events). */
  readonly gift: GiftId | null;
}

export interface ShieldEvent {
  readonly type: 'shield';
  readonly tick: number;
  readonly source: number;
  readonly target: number;
  readonly amount: number;
  /** The shield is gone from the start of this tick, if damage hasn't used it up first. */
  readonly expiresTick: number;
  /** The Gift that gave it, Light of Valinor, or null (section 12.5, Gift events). */
  readonly gift: GiftId | null;
}

/**
 * A Gift acts at tick 0 (section 12.5, Gift events): stats and mana after the `spawn` events,
 * Light of Valinor before its shields, and Horn of Helm Hammerhand before its stuns. Events only:
 * they change nothing in the fight.
 */
export interface GiftEvent {
  readonly type: 'gift';
  readonly tick: number;
  /** The team whose Gift it is. */
  readonly team: Team;
  readonly gift: GiftId;
  /** The units it acts on, by id in action-slot order: the team's own, or for the Horn every living enemy. */
  readonly units: readonly number[];
}

/** A unit a cast's step locked, and the tick the step reaches it (section 14, Aims). */
export interface AimUnit {
  readonly unit: number;
  readonly landTick: number;
}

/** A board hex a cast's step locked, in board coordinates, and the tick the step reaches it. */
export interface AimHex {
  readonly hex: Hex;
  readonly landTick: number;
}

/** How a step lands (section 14, Aims). Steps on the caster and its allies are always `strike`. */
export type AimDelivery = 'strike' | 'projectile' | 'lob' | 'dash' | 'charge';

/** What one of a cast's steps locked, and when it lands (section 14, Aims). */
export interface CastAim {
  /** The step's index in the ability's steps. Delayed steps have no aim. */
  readonly step: number;
  readonly select: Selector['kind'];
  /** Whom the step affects. */
  readonly side: 'enemy' | 'ally';
  readonly delivery: AimDelivery;
  /** For a unit selector, the locked units in the selection's order; empty for a hex selector. */
  readonly units: readonly AimUnit[];
  /**
   * For a hex selector, the locked hexes on the board: a line's or charge's from the caster
   * outwards, a cone's in its order, others by board row, then column. Empty for a unit selector.
   */
  readonly hexes: readonly AimHex[];
  /** The number of hits of a multi-hit `damage` in the step, otherwise 1. */
  readonly hits: number;
  /** Ticks between hits, after the first's `landTick`: 0 for a step with one hit. */
  readonly hitGap: number;
  /** For `area`, the hex it is around; for the selectors round the caster, its hex or its dash's destination. Null otherwise. */
  readonly centre: Hex | null;
}

/**
 * A unit casts its ability (section 10.6). Its targets and areas are locked now; the effects land
 * from `releaseTick`, the end of the wind-up, on the `landTick`s of `aims`, and the caster acts
 * again on `readyTick`. Delayed steps come later and have no aim. If an `interrupt` event for it
 * comes before `releaseTick`, none of this holds and nothing of the cast happens.
 */
export interface CastEvent {
  readonly type: 'cast';
  readonly tick: number;
  readonly unit: number;
  /** The ability's name. */
  readonly ability: string;
  readonly releaseTick: number;
  readonly readyTick: number;
  readonly aims: readonly CastAim[];
}

/**
 * A stun took hold on a caster in its wind-up and interrupted the cast (section 10.6, Interrupts),
 * right after that stun's `status` event. Nothing of the cast on `castTick` happens: its
 * `releaseTick`, `readyTick` and `aims`, and the `dash` event of its dash or charge, no longer hold,
 * and the caster's mana is back at max.
 */
export interface InterruptEvent {
  readonly type: 'interrupt';
  readonly tick: number;
  /** The caster. */
  readonly unit: number;
  /** The source of the stun that interrupted it. */
  readonly source: number;
  /** The tick of the `cast` event it interrupts. */
  readonly castTick: number;
}

/** A status starts, or a stun, stun immunity or untargetable is extended. */
export interface StatusEvent {
  readonly type: 'status';
  readonly tick: number;
  readonly source: number;
  readonly target: number;
  readonly status: StatusKind;
  /** The stat a buff or reduction changes; null for the other statuses. */
  readonly stat: BuffStat | null;
  /** A slow's or reduction's percent, or a buff's amount; null for the other statuses. */
  readonly value: number | null;
  /** The status is gone from the start of this tick; null if it lasts the rest of the fight (trait, item and kill buffs). */
  readonly expiresTick: number | null;
  /** The trait whose stack this is: the tide of battle's, growing power's or the Archer's; null otherwise. */
  readonly trait: Extract<TraitId, 'rohan' | 'istari' | 'archer'> | null;
}

/**
 * A Hobbit's stout heart shrugged off a stun, in place of the stun's `status` event (section 12.3,
 * Stout hearts). The stun didn't take hold, so it interrupted nothing.
 */
export interface ShrugEvent {
  readonly type: 'shrug';
  readonly tick: number;
  /** The Hobbit. */
  readonly unit: number;
  /** The unit whose stun it shrugged off. */
  readonly source: number;
  readonly status: 'stun';
  /** The shrugs it has left. */
  readonly left: number;
}

/**
 * A team's Nazgûl mark a new prey (section 12.3, Hunters of the Ring): at tick 0, and when a prey
 * dies and another takes its place.
 */
export interface PreyEvent {
  readonly type: 'prey';
  readonly tick: number;
  /** The hunting team. */
  readonly team: Team;
  /** Its new prey. */
  readonly unit: number;
}

export interface DeathEvent {
  readonly type: 'death';
  readonly tick: number;
  readonly unit: number;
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
  | PreyEvent
  | DeathEvent
  | EndEvent;
