// The building blocks abilities are written with (docs/sim-spec.md section 10.3): selectors,
// effects and steps, as the unit tables in this folder use them. Ability numbers are percents of the
// base values in rules.ts, so "1.2 D" in the docs is `damage(120)` and "0.6 S" is `shield(60)`.
// Other percentages are whole numbers too, and durations are in seconds.

import type { OriginId } from '../traits.js';
import type { AbilityStep, BonusVs, BuffStat, DamageType, Effect, Selector, UnitSelector } from '../ability-types.js';
import type { SummonId } from '../units.js';

// Selectors

export const SELF: UnitSelector = { kind: 'self' };
export const TARGET: UnitSelector = { kind: 'target' };
export const FARTHEST_ENEMY: UnitSelector = { kind: 'farthestEnemy' };
export const LOWEST_HEALTH_ENEMY: UnitSelector = { kind: 'lowestHealthEnemy' };
export const HIGHEST_HEALTH_ENEMY: UnitSelector = { kind: 'highestHealthEnemy' };
export const HIGHEST_MANA_ENEMY: UnitSelector = { kind: 'highestManaEnemy' };
export const ALL_ALLIES: Selector = { kind: 'allAllies' };
export const ADJACENT_ENEMIES: Selector = { kind: 'adjacentEnemies' };
export const CONE: Selector = { kind: 'cone' };

export const farthestEnemyWithin = (radius: number): UnitSelector => ({ kind: 'farthestEnemyWithin', radius });
export const nearestEnemies = (count: number): Selector => ({ kind: 'nearestEnemies', count });
export const lowestHealthPctAllies = (count: number): Selector => ({ kind: 'lowestHealthPctAllies', count });
export const lowestHealthPctAllyWithin = (radius: number, self: boolean): Selector => ({ kind: 'lowestHealthPctAllyWithin', radius, self });
export const alliesWithin = (radius: number, origin?: OriginId): Selector =>
  origin ? { kind: 'alliesWithin', radius, origin } : { kind: 'alliesWithin', radius };
export const enemiesWithin = (radius: number): Selector => ({ kind: 'enemiesWithin', radius });
export const area = (radius: number, around: UnitSelector): Selector => ({ kind: 'area', radius, around });
export const areaAtThrowLanding = (radius: number): Selector => ({ kind: 'area', radius, around: { kind: 'throwLanding' } });
export const lineThroughTarget = (length: number | 'edge'): Selector => ({ kind: 'line', length });
export const bounce = (count: number, jump: number): Selector => ({ kind: 'bounce', count, jump });

// Effects

type DamageOptions = Partial<Pick<Extract<Effect, { kind: 'damage' }>, 'hits' | 'canCrit' | 'bonusVs' | 'killBuff'>>;

export const damage = (pct: number, type: DamageType = 'physical', options: DamageOptions = {}): Effect => ({
  kind: 'damage',
  pct,
  type,
  ...options,
});
export const stun = (seconds: number): Effect => ({ kind: 'stun', seconds });
export const slow = (pct: number, seconds: number): Effect => ({ kind: 'slow', pct, seconds });
export const shield = (pct: number): Effect => ({ kind: 'shield', pct });
export const heal = (pct: number): Effect => ({ kind: 'heal', pct });
export const healFromDamage = (pct: number): Effect => ({ kind: 'healFromDamage', pct });
/** A buff for `seconds`, or with none, for the rest of the fight. */
export const buff = (stat: BuffStat, amount: number, seconds?: number): Effect =>
  seconds === undefined ? { kind: 'buff', stat, amount } : { kind: 'buff', stat, amount, seconds };
export const reduceResists = (pct: number, seconds: number, bonusVs?: BonusVs): Effect => ({
  kind: 'reduce',
  stats: ['armor', 'magicResist'],
  pct,
  seconds,
  ...(bonusVs === undefined ? {} : { bonusVs }),
});
export const against = (origins: readonly OriginId[], pct: number): BonusVs => ({ origins, pct });
export const untargetable = (seconds: number): Effect => ({ kind: 'untargetable', seconds });
export const stunImmune = (seconds: number): Effect => ({ kind: 'stunImmune', seconds });
export const DASH_ADJACENT: Effect = { kind: 'dashAdjacentTo' };
export const DASH_THROUGH_LINE: Effect = { kind: 'dashThroughLine' };
export const summon = (unit: SummonId, count: number): Effect => ({ kind: 'summon', unit, count });
export const taunt = (seconds: number): Effect => ({ kind: 'taunt', seconds });
export const silence = (seconds: number): Effect => ({ kind: 'silence', seconds });
export const knockback = (hexes: number): Effect => ({ kind: 'knockback', hexes });
export const SWAP: Effect = { kind: 'swap' };
export const throwNearBestCluster = (radius: number): Effect => ({ kind: 'throw', near: { kind: 'bestClusterHex', radius } });
export const execute = (belowPct: number): Effect => ({ kind: 'execute', belowPct });
export const PULL: Effect = { kind: 'pull' };
export const drainMana = (amount: number): Effect => ({ kind: 'drainMana', amount });
export const despair = (pct: number, seconds: number): Effect => ({ kind: 'despair', pct, seconds });
export const grace = (pct: number, seconds: number): Effect => ({ kind: 'grace', pct, seconds });
export const poison = (pct: number, seconds: number, type: DamageType, woundedPct: number): Effect => ({ kind: 'poison', pct, seconds, type, woundedPct });

// Steps

export const step = (select: Selector, ...effects: Effect[]): AbilityStep => ({ select, effects });
export const after = (delaySeconds: number, ...steps: AbilityStep[]): AbilityStep => ({ delaySeconds, steps });
