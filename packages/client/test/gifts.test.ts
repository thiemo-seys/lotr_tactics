import { GIFT_IDS, TEAM_ROWS, boardSlot, type GiftId, type GiftRecord, type TraitHolder } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import {
  boardAfterMove,
  fellowshipAmp,
  fellowshipChange,
  giftBadges,
  giftDraw,
  giftEffect,
  giftEffects,
  giftRows,
  giftText,
  highestTier,
  lastingTotal,
  totalText,
} from '../src/gifts.js';

describe('gift text', () => {
  it('describes every Gift from its data', () => {
    for (const id of GIFT_IDS) {
      const effect = giftEffect(id);
      expect(effect.length).toBeGreaterThan(0);
      expect(effect).not.toContain('undefined');
      expect(effect.endsWith('.')).toBe(true);
    }
  });

  it('reads naturally for each kind of Gift', () => {
    expect(giftText('bilbos-purse')).toBe("Bilbo's Purse (Silver)\nGain 12 gold.");
    expect(giftEffect('shield-wall')).toBe('Your front-row units gain +20 Armor, +20 Magic Resist.');
    expect(giftEffect('wisdom-of-the-istari')).toBe('Your units gain +30 Ability Power. Your units start combat with 20 more mana.');
    expect(giftEffect('muster-of-rohan')).toBe('Gain 2 random 3-cost units.');
    expect(giftEffect('return-of-the-king')).toBe('Gain a random 5-cost unit.');
    expect(giftEffect('elven-smiths')).toBe('Gain a random combined item.');
    expect(giftEffect('second-breakfast')).toBe('Your first reroll each round is free.');
    expect(giftEffect('mirror-of-galadriel')).toBe('Your shop rolls with the odds of one level higher.');
    expect(giftEffect('horse-lords')).toBe('Crest: counts one more Rider, if you have one.');
  });
});

describe('gift effects', () => {
  it('list one sentence per effect, the same sentences giftEffect joins', () => {
    expect(giftEffects('wisdom-of-the-istari')).toEqual(['Your units gain +30 Ability Power.', 'Your units start combat with 20 more mana.']);
    for (const id of GIFT_IDS) expect(giftEffects(id).join(' ')).toBe(giftEffect(id));
  });
});

const record = (gift: GiftId, changes: Partial<GiftRecord> = {}): GiftRecord => ({ gift, gold: 0, xp: 0, rerolls: 0, items: [], units: [], ...changes });

describe('the Gift chips', () => {
  it("show what a lasting Gift has given so far, once it is more than nothing", () => {
    expect(lastingTotal(record('second-breakfast'))).toBeNull();
    expect(lastingTotal(record('second-breakfast', { rerolls: 3, gold: 6 }))).toEqual({ amount: 6, kind: 'gold' });
    expect(lastingTotal(record('road-goes-ever-on', { xp: 4 }))).toEqual({ amount: 4, kind: 'xp' });
    expect(lastingTotal(record('treasure-of-erebor', { gold: 2 }))).toEqual({ amount: 2, kind: 'gold' });
    expect(totalText({ amount: 6, kind: 'gold' })).toBe('+6');
    expect(totalText({ amount: 4, kind: 'xp' })).toBe('+4 XP');
    // Gifts of a fixed amount, of shop odds, and those that act in fights have no total.
    for (const gift of ['bilbos-purse', 'mirror-of-galadriel', 'beorns-honey', 'pocketses'] as const) {
      expect(lastingTotal(record(gift, { gold: 12, items: ['blade'] }))).toBeNull();
    }
  });

  it('name what a random Gift drew, and nothing for a Gift of fixed gold', () => {
    expect(giftDraw(record('pocketses', { items: ['blade', 'cloak'] }))).toEqual({ items: ['blade', 'cloak'], units: [] });
    expect(giftDraw(record('muster-of-rohan', { units: ['eomer', 'theoden'] }))).toEqual({ items: [], units: ['eomer', 'theoden'] });
    expect(giftDraw(record('celebrimbors-forge', { items: ['sting', 'anduril'] }))!.items).toEqual(['sting', 'anduril']);
    expect(giftDraw(record('bilbos-purse', { gold: 12 }))).toBeNull();
    expect(giftDraw(record('pocketses'))).toBeNull();
  });

  it("badge the HUD pieces lasting Gifts change, in the highest tier's colour", () => {
    expect(giftBadges([])).toEqual([]);
    expect(giftBadges(['second-breakfast', 'beorns-honey'])).toEqual([{ piece: 'reroll', tier: 'silver', gifts: ['second-breakfast'] }]);
    expect(giftBadges(['road-goes-ever-on', 'treasure-of-erebor', 'mirror-of-galadriel'])).toEqual([
      { piece: 'level', tier: 'mithril', gifts: ['road-goes-ever-on', 'mirror-of-galadriel'] },
      { piece: 'gold', tier: 'gold', gifts: ['treasure-of-erebor'] },
    ]);
    expect(highestTier(['road-goes-ever-on', 'treasure-of-erebor'])).toBe('gold');
    expect(highestTier([])).toBeNull();
  });

  it('light the rows a row Gift reaches: Shield Wall the front row, High Ground the back', () => {
    expect(giftRows(['beorns-honey', 'fellowship'])).toEqual([]);
    expect(giftRows(['high-ground', 'shield-wall'])).toEqual([
      { row: TEAM_ROWS - 1, tier: 'silver', gifts: ['shield-wall'] },
      { row: 0, tier: 'silver', gifts: ['high-ground'] },
    ]);
  });

  it("give The Fellowship's amp now and what a drop would make it", () => {
    const board: (TraitHolder | null)[] = Array.from({ length: 28 }, () => null);
    board[boardSlot({ row: 3, col: 0 })] = { unitId: 'sam', items: [] };
    board[boardSlot({ row: 3, col: 1 })] = { unitId: 'gimli', items: [] };
    board[boardSlot({ row: 3, col: 2 })] = { unitId: 'frodo', items: [] };
    const bench: (TraitHolder | null)[] = [{ unitId: 'legolas', items: [] }, { unitId: 'merry', items: [] }, null];
    const owner = { board, bench };
    expect(fellowshipAmp(board)).toBe(8);
    expect(fellowshipChange(owner, null)).toEqual({ now: 8, after: null });
    // An Elf from the bench adds an origin; a third Hobbit doesn't.
    expect(fellowshipChange(owner, { from: { bench: 0 }, to: { row: 2, col: 0 } })).toEqual({ now: 8, after: 12 });
    expect(fellowshipChange(owner, { from: { bench: 1 }, to: { row: 2, col: 0 } })).toEqual({ now: 8, after: null });
    // Benching the only Dwarf takes one away; swapping him for the Elf keeps the count.
    expect(fellowshipChange(owner, { from: { row: 3, col: 1 }, to: { bench: 2 } })).toEqual({ now: 8, after: 4 });
    expect(fellowshipChange(owner, { from: { row: 3, col: 1 }, to: { bench: 0 } })).toEqual({ now: 8, after: null });
    // Moving on the board changes nothing.
    expect(fellowshipChange(owner, { from: { row: 3, col: 1 }, to: { row: 0, col: 5 } })).toEqual({ now: 8, after: null });
    const moved = boardAfterMove(owner, { bench: 0 }, { row: 3, col: 0 });
    expect(moved[boardSlot({ row: 3, col: 0 })]).toEqual({ unitId: 'legolas', items: [] });
  });
});
