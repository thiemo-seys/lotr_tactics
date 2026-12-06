// What a round's fights report: each fight, and the damage, gold, eliminations and forged
// components they bring (docs/game-spec.md section 9). game.ts exports these too.

import type { CombatInput, CombatResult } from '../combat/combat.js';
import type { ItemId } from '../data/items.js';

export interface FightReport {
  readonly kind: 'pvp' | 'ghost' | 'pve';
  /** The seat of team A. */
  readonly home: number;
  /** The seat of team B, the ghost's owner, or null for PvE. */
  readonly away: number | null;
  /** Enough to replay the fight with `createCombat`. */
  readonly input: CombatInput;
  readonly result: CombatResult;
}

/** The gold a player earned from a round's fights, by where it came from (sections 8.2, 9.7 and 9.12). */
export interface RoundGold {
  readonly seat: number;
  /** For a PvP or ghost win. */
  readonly win: number;
  /** For the win or loss streak. */
  readonly streak: number;
  /** A PvE round's loot. */
  readonly loot: number;
  /** The Seven's gold. */
  readonly rings: number;
}

export interface RoundReport {
  readonly stage: number;
  readonly round: number;
  readonly fights: readonly FightReport[];
  /** Damage taken, in seat order, for players who took any. */
  readonly damage: readonly { readonly seat: number; readonly amount: number }[];
  /** The gold the fights earned, in seat order, for players who earned any; it is paid when the fight phase ends. */
  readonly gold: readonly RoundGold[];
  /** Seats eliminated this round, best place first. */
  readonly eliminated: readonly number[];
  /** The place each seat in `eliminated` finishes in, in the same order. */
  readonly places: readonly number[];
  /** The components the forge of Erebor made, in seat order, for players it made any; paid with the gold. */
  readonly forged: readonly { readonly seat: number; readonly items: readonly ItemId[] }[];
}
