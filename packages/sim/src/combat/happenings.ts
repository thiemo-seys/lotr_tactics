import type { GiftId } from '../data/gifts.js';
import type { BuffStat, DamageType, Selector, SummonId } from '../data/units.js';
import type { Hex } from '../hex.js';
import type { Team } from '../types.js';
import type { StatusEvent } from './events.js';
import type { Unit } from './fighters.js';
import type { StatusEffect } from './interface.js';
import type { BaseStats } from './stats.js';

export type StackTrait = NonNullable<StatusEvent['trait']>;

export type Happening =
  | { readonly kind: 'buff'; readonly source: Unit; readonly target: Unit; readonly stat: BuffStat; readonly amount: number; readonly trait: StackTrait | null }
  | { readonly kind: 'shield'; readonly source: Unit; readonly target: Unit; readonly amount: number; readonly seconds: number; readonly gift: GiftId | null }
  | { readonly kind: 'status'; readonly source: Unit; readonly target: Unit; readonly effect: StatusEffect }
  | { readonly kind: 'heal'; readonly source: Unit; readonly target: Unit; readonly amount: number; readonly gift: GiftId | null }
  | { readonly kind: 'damage'; readonly source: Unit; readonly target: Unit; readonly raw: number; readonly type: DamageType; readonly from: 'trait' | 'item' }
  | { readonly kind: 'summon'; readonly team: Team; readonly owner: Unit | null; readonly near: Hex; readonly unitId: SummonId; readonly base: BaseStats }
  | { readonly kind: 'gift'; readonly team: Team; readonly gift: GiftId; readonly units: readonly Unit[] };

export type UnitsFor = (unit: Unit, selector: Selector) => readonly Unit[];

export function buff(source: Unit, target: Unit, stat: BuffStat, amount: number, trait: StackTrait | null = null): Happening {
  return { kind: 'buff', source, target, stat, amount, trait };
}

export function shield(source: Unit, target: Unit, amount: number, seconds: number, gift: GiftId | null = null): Happening {
  return { kind: 'shield', source, target, amount, seconds, gift };
}

export function status(source: Unit, target: Unit, effect: StatusEffect): Happening {
  return { kind: 'status', source, target, effect };
}

export function heal(source: Unit, target: Unit, amount: number, gift: GiftId | null = null): Happening {
  return { kind: 'heal', source, target, amount, gift };
}

export function itemDamage(source: Unit, target: Unit, raw: number, type: DamageType): Happening {
  return { kind: 'damage', source, target, raw, type, from: 'item' };
}
