import type { CombatInput, CombatResult } from '../combat/combat.js';
import type { ItemId } from '../data/items.js';

export interface FightReport {
  readonly kind: 'pvp' | 'ghost' | 'pve';
  readonly home: number;
  readonly away: number | null;
  readonly input: CombatInput;
  readonly result: CombatResult;
}

export interface RoundGold {
  readonly seat: number;
  readonly win: number;
  readonly streak: number;
  readonly loot: number;
  readonly rings: number;
}

export interface RoundReport {
  readonly stage: number;
  readonly round: number;
  readonly fights: readonly FightReport[];
  readonly damage: readonly { readonly seat: number; readonly amount: number }[];
  readonly gold: readonly RoundGold[];
  readonly eliminated: readonly number[];
  readonly places: readonly number[];
  readonly forged: readonly { readonly seat: number; readonly items: readonly ItemId[] }[];
}
