import type { SummonId, UnitId } from './units.js';
import type { OriginId } from './traits.js';

export type DamageType = 'physical' | 'magic' | 'true';

export type UnitSelector =
  | { readonly kind: 'self' }
  | { readonly kind: 'target' }
  | { readonly kind: 'farthestEnemy' }
  | { readonly kind: 'farthestEnemyWithin'; readonly radius: number }
  | { readonly kind: 'lowestHealthEnemy' }
  | { readonly kind: 'highestHealthEnemy' }
  | { readonly kind: 'highestManaEnemy' }
  | { readonly kind: 'nearestAlly' };

export interface ThrowLanding {
  readonly kind: 'throwLanding';
}

export interface BestClusterHex {
  readonly kind: 'bestClusterHex';
  readonly radius: number;
}

export type Selector =
  | UnitSelector
  | { readonly kind: 'nearestEnemies'; readonly count: number }
  | { readonly kind: 'lowestHealthPctAllies'; readonly count: number }
  | { readonly kind: 'lowestHealthPctAllyWithin'; readonly radius: number; readonly self: boolean }
  | { readonly kind: 'allAllies' }
  | { readonly kind: 'alliesWithin'; readonly radius: number; readonly origin?: OriginId }
  | { readonly kind: 'adjacentAllies' }
  | { readonly kind: 'adjacentEnemies' }
  | { readonly kind: 'enemiesWithin'; readonly radius: number }
  | {
      readonly kind: 'area';
      readonly radius: number;
      readonly around: UnitSelector | BestClusterHex | ThrowLanding;
    }
  | { readonly kind: 'line'; readonly length: number | 'edge' }
  | { readonly kind: 'cone' }
  | { readonly kind: 'bounce'; readonly count: number; readonly jump: number }
  | { readonly kind: 'nearSlide'; readonly radius: number };

export type BuffStat = 'attackDamagePct' | 'attackSpeedPct' | 'armor' | 'magicResist' | 'abilityPower';

export interface BonusVs {
  readonly origins: readonly OriginId[];
  readonly pct: number;
}

export type Effect =
  | {
      readonly kind: 'damage';
      readonly pct: number;
      readonly type: DamageType;
      readonly hits?: number;
      readonly canCrit?: boolean;
      readonly bonusVs?: BonusVs;
      readonly killBuff?: { readonly stat: BuffStat; readonly amount: number };
    }
  | { readonly kind: 'stun'; readonly seconds: number }
  | { readonly kind: 'slow'; readonly pct: number; readonly seconds: number }
  | { readonly kind: 'shield'; readonly pct: number; readonly seconds?: number }
  | { readonly kind: 'heal'; readonly pct: number }
  | { readonly kind: 'healFromDamage'; readonly pct: number }
  | { readonly kind: 'buff'; readonly stat: BuffStat; readonly amount: number; readonly seconds?: number }
  | {
      readonly kind: 'reduce';
      readonly stats: readonly ('armor' | 'magicResist')[];
      readonly pct: number;
      readonly seconds: number;
      readonly bonusVs?: BonusVs;
    }
  | { readonly kind: 'untargetable'; readonly seconds: number }
  | { readonly kind: 'stunImmune'; readonly seconds: number }
  | { readonly kind: 'dashAdjacentTo' }
  | { readonly kind: 'dashThroughLine' }
  | { readonly kind: 'slide'; readonly hexes: number }
  | { readonly kind: 'summon'; readonly unit: SummonId; readonly count: number }
  | { readonly kind: 'taunt'; readonly seconds: number }
  | { readonly kind: 'silence'; readonly seconds: number }
  | { readonly kind: 'knockback'; readonly hexes: number }
  | { readonly kind: 'swap' }
  | { readonly kind: 'throw'; readonly near: BestClusterHex }
  | { readonly kind: 'execute'; readonly belowPct: number }
  | { readonly kind: 'pull' }
  | { readonly kind: 'drainMana'; readonly amount: number }
  | { readonly kind: 'despair'; readonly pct: number; readonly seconds: number }
  | { readonly kind: 'grace'; readonly pct: number; readonly seconds: number }
  | { readonly kind: 'poison'; readonly pct: number; readonly seconds: number; readonly type: DamageType; readonly woundedPct: number };

export type AbilityStep =
  | { readonly select: Selector; readonly effects: readonly Effect[] }
  | { readonly delaySeconds: number; readonly steps: readonly AbilityStep[] };

export interface DamageReductionPassive {
  readonly kind: 'damageReduction';
  readonly pct: number;
  readonly fromOrigins: readonly OriginId[];
  readonly exceptUnits: readonly UnitId[];
}

export type Delivery = 'strike' | 'projectile' | 'lob';

export interface AbilityDef {
  readonly name: string;
  readonly windupSeconds: number;
  readonly delivery: Delivery;
  readonly steps: readonly AbilityStep[];
  readonly passive?: DamageReductionPassive;
}
