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

export function giftEffect(id: GiftId): string {
  return giftEffects(id).join(' ');
}

export function giftText(id: GiftId): string {
  return `${GIFTS[id].name} (${TIER_NAMES[GIFTS[id].tier]})\n${giftEffect(id)}`;
}

export const TIER_RANK: Readonly<Record<GiftTier, number>> = { silver: 0, gold: 1, mithril: 2 };

export function highestTier(gifts: readonly GiftId[]): GiftTier | null {
  let best: GiftTier | null = null;
  for (const id of gifts) {
    const { tier } = GIFTS[id];
    if (best === null || TIER_RANK[tier] > TIER_RANK[best]) best = tier;
  }
  return best;
}

export interface GiftTotal {
  readonly amount: number;
  readonly kind: 'gold' | 'xp';
}

export function lastingTotal(record: GiftRecord): GiftTotal | null {
  const economy = GIFTS[record.gift].economy;
  if (economy === undefined) return null;
  if (economy.xpPerRound !== undefined) return record.xp > 0 ? { amount: record.xp, kind: 'xp' } : null;
  if (economy.freeRerollsPerRound !== undefined || economy.maxInterest !== undefined) return record.gold > 0 ? { amount: record.gold, kind: 'gold' } : null;
  return null;
}

export function totalText(total: GiftTotal): string {
  return `+${total.amount}${total.kind === 'xp' ? ' XP' : ''}`;
}

export interface GiftDraw {
  readonly items: readonly ItemId[];
  readonly units: readonly UnitId[];
}

export function giftDraw(record: GiftRecord): GiftDraw | null {
  const economy = GIFTS[record.gift].economy;
  const random = economy !== undefined && (economy.components !== undefined || economy.combinedItems !== undefined || economy.units !== undefined);
  if (!random || (record.items.length === 0 && record.units.length === 0)) return null;
  return { items: record.items, units: record.units };
}

export type BadgedPiece = 'reroll' | 'level' | 'gold';

export interface GiftBadge {
  readonly piece: BadgedPiece;
  readonly tier: GiftTier;
  readonly gifts: readonly GiftId[];
}

function badgedPiece(id: GiftId): BadgedPiece | null {
  const economy = GIFTS[id].economy;
  if (economy === undefined) return null;
  if (economy.freeRerollsPerRound !== undefined) return 'reroll';
  if (economy.xpPerRound !== undefined || economy.shopLevels !== undefined) return 'level';
  if (economy.maxInterest !== undefined) return 'gold';
  return null;
}

export function giftBadges(gifts: readonly GiftId[]): GiftBadge[] {
  const pieces: readonly BadgedPiece[] = ['reroll', 'level', 'gold'];
  return pieces.flatMap((piece) => {
    const changing = gifts.filter((id) => badgedPiece(id) === piece);
    const tier = highestTier(changing);
    return tier === null ? [] : [{ piece, tier, gifts: changing }];
  });
}

export interface GiftRow {
  readonly row: number;
  readonly tier: GiftTier;
  readonly gifts: readonly GiftId[];
}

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

export function fellowshipAmp(board: readonly (TraitHolder | null)[]): number {
  return teamGiftAmpPct(['fellowship'], board.filter((u) => u !== null));
}

export interface AmpChange {
  readonly now: number;
  readonly after: number | null;
}

export function boardAfterMove<U>(owner: { readonly board: readonly (U | null)[]; readonly bench: readonly (U | null)[] }, from: Place, to: Place): (U | null)[] {
  const at = (place: Place) => ('bench' in place ? (owner.bench[place.bench] ?? null) : (owner.board[boardSlot(place)] ?? null));
  const board = [...owner.board];
  const moving = at(from);
  const there = at(to);
  if (!('bench' in from)) board[boardSlot(from)] = there;
  if (!('bench' in to)) board[boardSlot(to)] = moving;
  return board;
}

export function fellowshipChange(owner: { readonly board: readonly (TraitHolder | null)[]; readonly bench: readonly (TraitHolder | null)[] }, move: { readonly from: Place; readonly to: Place } | null): AmpChange {
  const now = fellowshipAmp(owner.board);
  if (move === null) return { now, after: null };
  const after = fellowshipAmp(boardAfterMove(owner, move.from, move.to));
  return { now, after: after === now ? null : after };
}
