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
 * An ability moves a unit to another hex, not by its own move or dash (section 10.6, Displacement):
 * a knockback as the step lands, a swap's two at the release (the caster's first), a throw's and a
 * pull's at the release. The unit's hex is the last of `path` from `departTick`, this tick, and it is
 * busy until `arriveTick`. None for a unit that isn't moved: Large, shrugged, with no room, already
 * next to a puller, or a throw, swap or pull that didn't happen.
 */
export interface DisplaceEvent {
  readonly type: 'displace';
  readonly tick: number;
  readonly unit: number;
  /** The caster whose ability moved it. */
  readonly source: number;
  readonly kind: 'knockback' | 'swap' | 'throw' | 'pull';
  /**
   * The hexes it passes, in board coordinates, from the hex it sets off from to the one it ends on:
   * every hex for a knockback, the two ends for a swap, throw or pull.
   */
  readonly path: readonly Hex[];
  readonly departTick: number;
  readonly arriveTick: number;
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
  /**
   * The unit whose Grace saved the target from this damage (section 9.1, Grace): the target was left
   * at 1 Health, `amount` is what it actually took, and its Grace is spent. The Grace's `heal` event
   * comes right after, unless Grip stops it. Null for every other damage.
   */
  readonly savedBy: number | null;
  /** True for a poison's damage, one second's of it, through the queue (section 9.1); false for every other damage. */
  readonly poison: boolean;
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

/**
 * How a step lands (section 14, Aims). Steps on the caster and its allies are always `strike`. A
 * `throw` step's unit is the one to be thrown, its `landTick` the lob's landing; a `pull` step's unit
 * the one to be pulled, its `landTick` when it is due to arrive.
 */
export type AimDelivery = 'strike' | 'projectile' | 'lob' | 'dash' | 'charge' | 'throw' | 'pull';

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
  /**
   * For `area`, the hex it is around (around `throwLanding`, the throw's landing hex); for the
   * selectors round the caster, its hex or its dash's destination. Null otherwise.
   */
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

/**
 * A status starts, or a stun, stun immunity, untargetable or silence is extended. A taunt always
 * replaces the current one, with its event; one that ends early, as its taunter dies or becomes
 * untargetable to the unit, emits nothing more (section 12.1).
 */
export interface StatusEvent {
  readonly type: 'status';
  readonly tick: number;
  /** For a `taunt`, the taunter. */
  readonly source: number;
  readonly target: number;
  readonly status: StatusKind;
  /** The stat a buff or reduction changes; null for the other statuses. */
  readonly stat: BuffStat | null;
  /**
   * A slow's, Despair's, reduction's or Wounded's percent, a buff's amount, the heal a Grace holds or
   * the damage a second a poison holds, the last two not rounded until they are dealt; null for the
   * other statuses. A `wounded` event gives the Wounded as the poison left it, renewed or new.
   */
  readonly value: number | null;
  /** The status is gone from the start of this tick; null if it lasts the rest of the fight (trait, item, kill and fight-long ability buffs). */
  readonly expiresTick: number | null;
  /** The trait whose stack this is: the tide of battle's, growing power's or the Archer's; null otherwise. */
  readonly trait: Extract<TraitId, 'rohan' | 'istari' | 'archer'> | null;
}

/**
 * A Hobbit's stout heart shrugged off an enemy's control effect, in place of its `status` or
 * `displace` event (section 12.3, Stout hearts). It didn't take hold, so a stun interrupted nothing.
 */
export interface ShrugEvent {
  readonly type: 'shrug';
  readonly tick: number;
  /** The Hobbit. */
  readonly unit: number;
  /** The unit whose control effect it shrugged off. */
  readonly source: number;
  /** What it shrugged off. */
  readonly status: 'stun' | 'silence' | 'taunt' | 'knockback' | 'throw' | 'pull';
  /** The shrugs it has left. */
  readonly left: number;
}

/**
 * A `drainMana` effect took mana from a unit (section 10.3): at least 1, as it had no more to lose.
 * None for a unit at 0 mana.
 */
export interface DrainEvent {
  readonly type: 'drain';
  readonly tick: number;
  /** The caster. */
  readonly source: number;
  readonly target: number;
  /** The mana it lost. */
  readonly amount: number;
}

/**
 * Feeding the carry (section 12.3): a Sage's cast went off and the fed unit gained mana, emitted at
 * the release after growing power's events. `amount` is what it actually gained, 0 if it was casting
 * or at max mana. None with no unit to feed.
 */
export interface FeedEvent {
  readonly type: 'feed';
  readonly tick: number;
  /** The Sage whose cast went off. */
  readonly unit: number;
  /** The fed unit. */
  readonly target: number;
  readonly amount: number;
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
  /**
   * The caster whose `execute` killed it, or null for any other death (section 10.3). An execute
   * emits no `damage` event, so this is how the client knows.
   */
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
