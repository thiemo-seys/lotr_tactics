import { MANA, OVERTIME } from '../data/rules.js';
import type { DamageType } from '../data/units.js';
import { roll, type Rng } from '../rng.js';
import { overtimeSeconds } from './time.js';

export interface AttackRoll {
  readonly dodged: boolean;
  readonly crit: boolean;
}

export function rollAttack(rng: Rng, critChancePct: number, dodgePct: number): AttackRoll {
  if (dodgePct > 0 && roll(rng, dodgePct / 100)) return { dodged: true, crit: false };
  return { dodged: false, crit: roll(rng, critChancePct / 100) };
}

export function overtimePct(tick: number): number {
  return 100 + OVERTIME.damagePctPerSecond * overtimeSeconds(tick);
}

export interface DamageModifiers {
  readonly ampPct: number;
  readonly overtimePct: number;
  readonly reductionPct: number;
}

export function finalDamage(
  raw: number,
  type: DamageType,
  target: { readonly armor: number; readonly magicResist: number },
  modifiers: DamageModifiers,
): number {
  const resist = type === 'physical' ? target.armor : type === 'magic' ? target.magicResist : 0;
  const amount =
    (raw * (100 + modifiers.ampPct) * modifiers.overtimePct * 100 * (100 - modifiers.reductionPct)) /
    (100 * 100 * (100 + resist) * 100);
  return Math.max(0, Math.round(amount));
}

export function manaFromDamage(damage: number): number {
  return Math.min(Math.floor((damage * MANA.fromDamagePct) / 100), MANA.fromDamageMaxPerHit);
}
