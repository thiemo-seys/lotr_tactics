// How Gifts of Lothlórien read in the client (docs/game-spec.md section 12): tier names and what
// each Gift does, built from the Gift data, so the numbers shown are always the sim's. No Three.js
// or DOM, so it can be tested.

import {
  GIFTS,
  TEAM_ROWS,
  TRAITS,
  boardSlot,
  teamGiftAmpPct,
  type GiftId,
  type GiftRecord,
  type GiftTier,
  type ItemId,
  type Place,
  type TraitHolder,
  type UnitId,
} from '@lotr-tactics/sim';
import { statsText } from './items.js';

export const TIER_NAMES: Readonly<Record<GiftTier, string>> = { silver: 'Silver', gold: 'Gold', mithril: 'Mithril' };

const WHO = { all: 'Your units', front: 'Your front-row units', back: 'Your back-row units' } as const;

const plural = (n: number, one: string, many: string) => (n === 1 ? one : `${n} ${many}`);

/** What a Gift does, one sentence per effect. */
export function giftEffects(id: GiftId): string[] {
  const { combat, economy } = GIFTS[id];
  const lines: string[] = [];
  if (combat !== undefined) {
    if (combat.stats !== undefined) lines.push(`${WHO[combat.who ?? 'all']} gain ${statsText(combat.stats)}.`);
    if (combat.startMana !== undefined) lines.push(`Your units start combat with ${combat.startMana} more mana.`);
    if (combat.startShield !== undefined) {
      lines.push(`At combat start, your units gain a ${combat.startShield.amount} shield for ${combat.startShield.seconds} seconds.`);
    }
    if (combat.regenPct !== undefined) lines.push(`Your units regenerate ${combat.regenPct}% of max Health every second.`);
    if (combat.damageAmpPct !== undefined) lines.push(`Your units deal ${combat.damageAmpPct}% more damage.`);
    if (combat.damageAmpPctPerOrigin !== undefined) {
      lines.push(`Your units deal ${combat.damageAmpPctPerOrigin}% more damage for each different origin among them.`);
    }
    if (combat.stunEnemiesSeconds !== undefined) lines.push(`At combat start, all enemies are stunned for ${combat.stunEnemiesSeconds} seconds.`);
    if (combat.crest !== undefined) lines.push(`Crest: counts one more ${TRAITS[combat.crest].name}, if you have one.`);
  }
  if (economy !== undefined) {
    if (economy.gold !== undefined) lines.push(`Gain ${economy.gold} gold.`);
    if (economy.components !== undefined) lines.push(`Gain ${plural(economy.components, 'a random item component', 'random item components')}.`);
    if (economy.combinedItems !== undefined) lines.push(`Gain ${plural(economy.combinedItems, 'a random combined item', 'random combined items')}.`);
    if (economy.units !== undefined) {
      const { cost, count } = economy.units;
      lines.push(`Gain ${plural(count, `a random ${cost}-cost unit`, `random ${cost}-cost units`)}.`);
    }
    if (economy.xpPerRound !== undefined) lines.push(`Gain ${economy.xpPerRound} more XP every round.`);
    if (economy.freeRerollsPerRound !== undefined) {
      const n = economy.freeRerollsPerRound;
      lines.push(n === 1 ? 'Your first reroll each round is free.' : `Your first ${n} rerolls each round are free.`);
    }
    if (economy.maxInterest !== undefined) lines.push(`Interest can reach ${economy.maxInterest} gold more.`);
    if (economy.shopLevels !== undefined) lines.push(`Your shop rolls with the odds of ${plural(economy.shopLevels, 'one level', 'levels')} higher.`);
  }
  return lines;
}

/** What a Gift does, in one line. */
export function giftEffect(id: GiftId): string {
  return giftEffects(id).join(' ');
}

/** A Gift's name, tier and effect. */
export function giftText(id: GiftId): string {
  return `${GIFTS[id].name} (${TIER_NAMES[GIFTS[id].tier]})\n${giftEffect(id)}`;
}

// What the play page shows of the person's Gifts besides their text (docs/game-spec.md section 12,
// Gifts and HUD): what each has given, from its record (section 9.10, Records), the HUD's badges for
// lasting Gifts, the rows a row Gift reaches, and The Fellowship's amp.

/** The tiers from lowest to highest. */
export const TIER_RANK: Readonly<Record<GiftTier, number>> = { silver: 0, gold: 1, mithril: 2 };

/** The highest tier among some Gifts, or null for none. */
export function highestTier(gifts: readonly GiftId[]): GiftTier | null {
  let best: GiftTier | null = null;
  for (const id of gifts) {
    const { tier } = GIFTS[id];
    if (best === null || TIER_RANK[tier] > TIER_RANK[best]) best = tier;
  }
  return best;
}

/** What a lasting Gift has given so far, shown at the end of its chip: gold or XP. */
export interface GiftTotal {
  readonly amount: number;
  readonly kind: 'gold' | 'xp';
}

/**
 * What a lasting Gift has given so far, from its record, once that is more than nothing: the gold
 * its free rerolls saved (Second Breakfast), the XP it added (The Road Goes Ever On), or the interest
 * above the usual cap (Treasure of Erebor). Null for other Gifts, and before they have given anything.
 */
export function lastingTotal(record: GiftRecord): GiftTotal | null {
  const economy = GIFTS[record.gift].economy;
  if (economy === undefined) return null;
  if (economy.xpPerRound !== undefined) return record.xp > 0 ? { amount: record.xp, kind: 'xp' } : null;
  if (economy.freeRerollsPerRound !== undefined || economy.maxInterest !== undefined) return record.gold > 0 ? { amount: record.gold, kind: 'gold' } : null;
  return null;
}

/** The total's words on the chip, such as "+6 gold" or "+4 XP". */
export function totalText(total: GiftTotal): string {
  return `+${total.amount}${total.kind === 'xp' ? ' XP' : ''}`;
}

/** What a Gift drew at random when picked: its items and units, in the order drawn. */
export interface GiftDraw {
  readonly items: readonly ItemId[];
  readonly units: readonly UnitId[];
}

/**
 * What a Gift that draws its reward at random (components, combined items or units) drew, from its
 * record; null for a Gift of a fixed reward, whose effect already says what it gave, and for one that
 * drew nothing.
 */
export function giftDraw(record: GiftRecord): GiftDraw | null {
  const economy = GIFTS[record.gift].economy;
  const random = economy !== undefined && (economy.components !== undefined || economy.combinedItems !== undefined || economy.units !== undefined);
  if (!random || (record.items.length === 0 && record.units.length === 0)) return null;
  return { items: record.items, units: record.units };
}

/** A HUD piece a lasting Gift changes: Reroll, the level or the gold. */
export type BadgedPiece = 'reroll' | 'level' | 'gold';

/** A brooch on a HUD piece, in the colour of the highest tier among the Gifts that change it. */
export interface GiftBadge {
  readonly piece: BadgedPiece;
  readonly tier: GiftTier;
  /** The Gifts that change the piece, in the order the person picked them. */
  readonly gifts: readonly GiftId[];
}

/** Which HUD piece a lasting Gift changes: free rerolls the Reroll button, XP and shop odds the level, interest the gold. */
function badgedPiece(id: GiftId): BadgedPiece | null {
  const economy = GIFTS[id].economy;
  if (economy === undefined) return null;
  if (economy.freeRerollsPerRound !== undefined) return 'reroll';
  if (economy.xpPerRound !== undefined || economy.shopLevels !== undefined) return 'level';
  if (economy.maxInterest !== undefined) return 'gold';
  return null;
}

/** The HUD's Gift badges: one for each piece a lasting Gift changes, in the order reroll, level, gold. */
export function giftBadges(gifts: readonly GiftId[]): GiftBadge[] {
  const pieces: readonly BadgedPiece[] = ['reroll', 'level', 'gold'];
  return pieces.flatMap((piece) => {
    const changing = gifts.filter((id) => badgedPiece(id) === piece);
    const tier = highestTier(changing);
    return tier === null ? [] : [{ piece, tier, gifts: changing }];
  });
}

/** A row of the person's board that row Gifts reach, in their own perspective: 3 is the front row and 0 the back. */
export interface GiftRow {
  readonly row: number;
  readonly tier: GiftTier;
  readonly gifts: readonly GiftId[];
}

/**
 * The rows of a player's board that their row Gifts reach (Shield Wall the front row, High Ground
 * the back row; docs/sim-spec.md section 12.5), front row first, each in the highest tier's colour
 * among the Gifts that reach it.
 */
export function giftRows(gifts: readonly GiftId[]): GiftRow[] {
  const rowOf = (id: GiftId): number | null => {
    const who = GIFTS[id].combat?.stats === undefined ? undefined : GIFTS[id].combat?.who;
    return who === 'front' ? TEAM_ROWS - 1 : who === 'back' ? 0 : null;
  };
  return [TEAM_ROWS - 1, 0].flatMap((row) => {
    const reaching = gifts.filter((id) => rowOf(id) === row);
    const tier = highestTier(reaching);
    return tier === null ? [] : [{ row, tier, gifts: reaching }];
  });
}

/** The Fellowship's damage amp for a board's units, in percent: so much for each different origin among them. */
export function fellowshipAmp(board: readonly (TraitHolder | null)[]): number {
  return teamGiftAmpPct(['fellowship'], board.filter((u) => u !== null));
}

/** The Fellowship's amp now, and what a unit's drop would make it, if it changes. */
export interface AmpChange {
  readonly now: number;
  readonly after: number | null;
}

/**
 * The board as moving the unit at `from` to `to` would leave it, swapping with a unit there, as the
 * game moves units (section 7.4); the board as it is when the move takes nothing on or off it.
 */
export function boardAfterMove<U>(owner: { readonly board: readonly (U | null)[]; readonly bench: readonly (U | null)[] }, from: Place, to: Place): (U | null)[] {
  const at = (place: Place) => ('bench' in place ? (owner.bench[place.bench] ?? null) : (owner.board[boardSlot(place)] ?? null));
  const board = [...owner.board];
  const moving = at(from);
  const there = at(to);
  if (!('bench' in from)) board[boardSlot(from)] = there;
  if (!('bench' in to)) board[boardSlot(to)] = moving;
  return board;
}

/** The Fellowship's amp now, and after dropping a dragged unit at `to`, if that changes it. */
export function fellowshipChange(owner: { readonly board: readonly (TraitHolder | null)[]; readonly bench: readonly (TraitHolder | null)[] }, move: { readonly from: Place; readonly to: Place } | null): AmpChange {
  const now = fellowshipAmp(owner.board);
  if (move === null) return { now, after: null };
  const after = fellowshipAmp(boardAfterMove(owner, move.from, move.to));
  return { now, after: after === now ? null : after };
}
