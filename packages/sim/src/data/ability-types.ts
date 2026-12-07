// The language abilities are written in: selectors, effects, steps and deliveries (docs/sim-spec.md
// section 10). The abilities themselves are in units.ts, which exports these types too.

import type { SummonId, UnitId } from './units.js';
import type { OriginId } from './traits.js';

export type DamageType = 'physical' | 'magic' | 'true';

/** Selects a single unit. */
export type UnitSelector =
  | { readonly kind: 'self' }
  /** The caster's current target. */
  | { readonly kind: 'target' }
  | { readonly kind: 'farthestEnemy' }
  /** The farthest enemy within `radius` hexes of the caster: the Olog-hai's, and the flank charge's. */
  | { readonly kind: 'farthestEnemyWithin'; readonly radius: number }
  /** Lowest current Health. */
  | { readonly kind: 'lowestHealthEnemy' }
  /** Highest current Health. */
  | { readonly kind: 'highestHealthEnemy' }
  /** Most current mana, a number rather than a share of max mana (sim-spec 10.3). */
  | { readonly kind: 'highestManaEnemy' }
  /** Excludes the caster. */
  | { readonly kind: 'nearestAlly' };

/** The hex an earlier step's `throw` chose to land its unit on (sim-spec 10.4, Throw). */
export interface ThrowLanding {
  readonly kind: 'throwLanding';
}

/** The hex with the most targetable enemies within `radius` (sim-spec 10.4). */
export interface BestClusterHex {
  readonly kind: 'bestClusterHex';
  readonly radius: number;
}

/** Selects the units a step's effects apply to. Geometry is in docs/sim-spec.md section 10.4. */
export type Selector =
  | UnitSelector
  | { readonly kind: 'nearestEnemies'; readonly count: number }
  | { readonly kind: 'lowestHealthPctAllies'; readonly count: number }
  /**
   * The ally with the lowest Health % within `radius` hexes of the caster; the caster is one of the
   * candidates only with `self` (sim-spec 10.3). For a `swap`, an ally whose hex another cast's swap
   * has claimed or holds isn't a candidate.
   */
  | { readonly kind: 'lowestHealthPctAllyWithin'; readonly radius: number; readonly self: boolean }
  | { readonly kind: 'allAllies' }
  /** Includes the caster. With `origin`, only allies of that origin. */
  | { readonly kind: 'alliesWithin'; readonly radius: number; readonly origin?: OriginId }
  | { readonly kind: 'adjacentAllies' }
  | { readonly kind: 'adjacentEnemies' }
  /** Around the caster. */
  | { readonly kind: 'enemiesWithin'; readonly radius: number }
  /** Enemies within `radius` of a unit, of the hex with the most enemies around it, or of an earlier step's throw's landing hex. */
  | {
      readonly kind: 'area';
      readonly radius: number;
      readonly around: UnitSelector | BestClusterHex | ThrowLanding;
    }
  /** Enemies on the line from the caster through its target. */
  | { readonly kind: 'line'; readonly length: number | 'edge' }
  /** Enemies in the cone facing the caster's target. */
  | { readonly kind: 'cone' }
  /** Starts at the caster's target. */
  | { readonly kind: 'bounce'; readonly count: number; readonly jump: number };

export type BuffStat = 'attackDamagePct' | 'attackSpeedPct' | 'armor' | 'magicResist' | 'abilityPower';

/** A bigger effect against targets of any of these origins (sim-spec 10.3, `bonusVs`). */
export interface BonusVs {
  readonly origins: readonly OriginId[];
  /** For damage, the multiplier on the raw damage; for a reduction, the percent in its place. */
  readonly pct: number;
}

export type Effect =
  | {
      readonly kind: 'damage';
      /** Percent of D, per hit. */
      readonly pct: number;
      readonly type: DamageType;
      readonly hits?: number;
      readonly canCrit?: boolean;
      /** A damage multiplier against targets of these origins, e.g. Éowyn's 200 against Nazgûl. */
      readonly bonusVs?: BonusVs;
      /** Each unit this damage kills gives the caster this buff for the rest of the fight (Gimli's tally). */
      readonly killBuff?: { readonly stat: BuffStat; readonly amount: number };
    }
  | { readonly kind: 'stun'; readonly seconds: number }
  /** Reduces Attack Speed. */
  | { readonly kind: 'slow'; readonly pct: number; readonly seconds: number }
  /** Percent of S. Lasts `ABILITIES.shieldSeconds` unless `seconds` is set. */
  | { readonly kind: 'shield'; readonly pct: number; readonly seconds?: number }
  /** Percent of H. */
  | { readonly kind: 'heal'; readonly pct: number }
  /** Heals the caster for a percent of each hit's damage, as that hit lands. */
  | { readonly kind: 'healFromDamage'; readonly pct: number }
  /** With no `seconds`, it lasts the rest of the fight, and each cast adds its own (sim-spec 10.3). */
  | { readonly kind: 'buff'; readonly stat: BuffStat; readonly amount: number; readonly seconds?: number }
  /** Lowers Armor and/or Magic Resist by a percent. */
  | {
      readonly kind: 'reduce';
      readonly stats: readonly ('armor' | 'magicResist')[];
      readonly pct: number;
      readonly seconds: number;
      /** A target of these origins gets `bonusVs.pct` instead, e.g. Merry's 60 against a Nazgûl. */
      readonly bonusVs?: BonusVs;
    }
  | { readonly kind: 'untargetable'; readonly seconds: number }
  | { readonly kind: 'stunImmune'; readonly seconds: number }
  /**
   * The caster dashes next to the selected unit, which becomes its target. The step's later
   * effects, and the ability's later steps, land when it arrives.
   */
  | { readonly kind: 'dashAdjacentTo' }
  /**
   * With a `line` selector: the caster charges to the farthest free hex on the line, and the step's
   * other effects land on each enemy as the charge reaches its hex.
   */
  | { readonly kind: 'dashThroughLine' }
  /** Placed next to the caster on its own half (docs/sim-spec.md section 10.3). */
  | { readonly kind: 'summon'; readonly unit: SummonId; readonly count: number }
  /** The unit's target is the caster until the taunt ends (sim-spec 12.1, Taunt). */
  | { readonly kind: 'taunt'; readonly seconds: number }
  /** The unit can't start a cast (sim-spec 12.1, Silence). */
  | { readonly kind: 'silence'; readonly seconds: number }
  /** Pushes each unit the step reaches up to `hexes` away from the knockback's origin (sim-spec 10.4, Knockback). */
  | { readonly kind: 'knockback'; readonly hexes: number }
  /** The caster and the one ally the step selects trade hexes (sim-spec 10.6, Swaps). */
  | { readonly kind: 'swap' }
  /**
   * Lifts the one enemy the step selects at the release and lands it with the lob on the free hex
   * nearest `near` (sim-spec 10.4 and 10.6, Throws). A later step's `area` around `throwLanding`
   * strikes round it.
   */
  | { readonly kind: 'throw'; readonly near: BestClusterHex }
  /** Each unit the step reaches that is left alive below `belowPct`% of its max Health dies (sim-spec 10.3). */
  | { readonly kind: 'execute'; readonly belowPct: number }
  /**
   * Drags the one enemy the step selects to the free hex next to the caster nearest it, chosen and
   * claimed at the cast; the step's effects after it land as it arrives (sim-spec 10.4 and 10.6, Pulls).
   */
  | { readonly kind: 'pull' }
  /** Each unit the step reaches loses this much mana, never going below 0 (sim-spec 10.3). */
  | { readonly kind: 'drainMana'; readonly amount: number }
  /** Despair: the damage the unit deals is cut by `pct` for `seconds` (sim-spec 12.1). */
  | { readonly kind: 'despair'; readonly pct: number; readonly seconds: number }
  /**
   * Grace for `seconds`, holding a heal of `pct` percent of H worked out as the step lands: the next
   * damage that would bring the unit to 0 Health leaves it at 1 and heals it (sim-spec 10.3, 12.1).
   */
  | { readonly kind: 'grace'; readonly pct: number; readonly seconds: number }
  /**
   * A poison for `seconds`: `pct` percent of D of `type` a second, worked out as the step lands and
   * dealt once a second through the queue, and Wounded by `woundedPct` while it lasts, which cuts the
   * heals the unit receives (sim-spec 10.3, 10.6 and 12.1).
   */
  | { readonly kind: 'poison'; readonly pct: number; readonly seconds: number; readonly type: DamageType; readonly woundedPct: number };

export type AbilityStep =
  | { readonly select: Selector; readonly effects: readonly Effect[] }
  /** Runs `steps` this long after the end of the wind-up, through the combat queue. */
  | { readonly delaySeconds: number; readonly steps: readonly AbilityStep[] };

export interface DamageReductionPassive {
  readonly kind: 'damageReduction';
  readonly pct: number;
  readonly fromOrigins: readonly OriginId[];
  readonly exceptUnits: readonly UnitId[];
}

/**
 * How an ability reaches enemies (docs/sim-spec.md section 10.6): at the end of its wind-up, as a
 * projectile that flies to the units or hexes it locked, or lobbed onto its hexes. Steps on the
 * caster and its allies always land as a strike.
 */
export type Delivery = 'strike' | 'projectile' | 'lob';

export interface AbilityDef {
  readonly name: string;
  /** How long the caster winds up before the ability goes off (section 10.6). */
  readonly windupSeconds: number;
  readonly delivery: Delivery;
  readonly steps: readonly AbilityStep[];
  readonly passive?: DamageReductionPassive;
}
