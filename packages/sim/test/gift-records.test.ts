// What each Gift has given, in `PlayerView.giftRecords` (docs/game-spec.md section 9.10, Records).

import { describe, expect, it } from 'vitest';
import { COMBINED_ITEM_IDS } from '../src/combat/items.js';
import { INCOME, PLAYER, SHOP, XP } from '../src/data/economy.js';
import { GIFTS, type GiftId } from '../src/data/gifts.js';
import { COMPONENTS } from '../src/data/items.js';
import { UNITS, type UnitId } from '../src/data/units.js';
import { createGame } from '../src/game/game.js';
import { Player, type GiftRecord } from '../src/game/player.js';
import { Pool } from '../src/game/pool.js';
import { createRng, randomInt } from '../src/rng.js';
import { playerOf, skipTo } from './fixtures.js';

const GIFT_SEED = 2;

function setup(gold = 0) {
  const pool = new Pool();
  let nextId = 0;
  const player = new Player(0, { pool, nextUnitId: () => nextId++ }, createRng(1), createRng(GIFT_SEED));
  player.gold = gold;
  return { pool, player };
}

/** Picks a Gift by offering exactly it. */
function take(player: Player, gift: GiftId): void {
  player.giftOffer = [gift];
  expect(player.pickGift(0)).toEqual({ ok: true });
}

/** Gives a player Gifts as if picked, without their rewards. */
function hold(player: Player, ...gifts: GiftId[]): void {
  player.gifts.push(...gifts);
}

const empty = (gift: GiftId): GiftRecord => ({ gift, gold: 0, xp: 0, rerolls: 0, items: [], units: [] });

const recordOf = (player: Player, gift: GiftId) => player.giftRecords.find((r) => r.gift === gift)!;

/** Empties the pool of every unit of a cost but one. */
function leaveOnly(pool: Pool, unitId: UnitId): void {
  const cost = UNITS[unitId].cost;
  for (const id of Object.keys(UNITS) as UnitId[]) if (UNITS[id].cost === cost && id !== unitId) pool.take(id, pool.count(id));
}

describe('gift records', () => {
  it('are one for each Gift, in the order of the Gifts, starting empty', () => {
    const { player } = setup();
    expect(player.giftRecords).toEqual([]);
    take(player, 'mirror-of-galadriel');
    take(player, 'beorns-honey');
    take(player, 'guard-of-the-citadel');
    expect(player.giftRecords).toEqual([empty('mirror-of-galadriel'), empty('beorns-honey'), empty('guard-of-the-citadel')]);
    // A Gift held without being picked has its record too.
    hold(player, 'second-breakfast');
    expect(player.giftRecords.map((r) => r.gift)).toEqual(player.gifts);
  });

  it('hold the gold, components and combined items given at the pick, as drawn, with no draw of their own', () => {
    const { player } = setup(3);
    take(player, 'bilbos-purse');
    take(player, 'pocketses');
    take(player, 'celebrimbors-forge');
    // The same draws from the Gift generator, in the same order: components, then combined items.
    const rng = createRng(GIFT_SEED);
    const components = [0, 1].map(() => COMPONENTS[randomInt(rng, COMPONENTS.length)]!);
    const combined = [0, 1].map(() => COMBINED_ITEM_IDS[randomInt(rng, COMBINED_ITEM_IDS.length)]!);
    expect(player.giftRecords).toEqual([
      { ...empty('bilbos-purse'), gold: GIFTS['bilbos-purse'].economy!.gold },
      { ...empty('pocketses'), items: components },
      { ...empty('celebrimbors-forge'), items: combined },
    ]);
    expect(player.items).toEqual([...components, ...combined]);
  });

  it('hold the units given at the pick, after falling back to a lower cost, merged or waiting for room', () => {
    const { player } = setup();
    take(player, 'muster-of-rohan');
    expect(recordOf(player, 'muster-of-rohan').units).toEqual(player.bench.filter((u) => u !== null).map((u) => u.unitId));
    expect(recordOf(player, 'muster-of-rohan').units).toHaveLength(2);

    // No 5-costs left: Return of the King gives a 4-cost, and its record says which.
    const fallback = setup();
    for (const id of Object.keys(UNITS) as UnitId[]) if (UNITS[id].cost === 5) fallback.pool.take(id, fallback.pool.count(id));
    take(fallback.player, 'return-of-the-king');
    const [gained] = recordOf(fallback.player, 'return-of-the-king').units;
    expect(UNITS[gained!].cost).toBe(4);
    expect(fallback.player.bench[0]!.unitId).toBe(gained);

    // Only one 5-cost left, and two copies of it on the bench: it merges, and is recorded.
    const merging = setup();
    leaveOnly(merging.pool, 'sauron');
    merging.pool.take('sauron', 2);
    merging.player.bench[0] = { id: 100, unitId: 'sauron', star: 1, items: [] };
    merging.player.bench[1] = { id: 101, unitId: 'sauron', star: 1, items: [] };
    take(merging.player, 'return-of-the-king');
    expect(merging.player.bench[0]).toMatchObject({ unitId: 'sauron', star: 2 });
    expect(recordOf(merging.player, 'return-of-the-king').units).toEqual(['sauron']);

    // A full bench: the unit waits for room, and is recorded.
    const full = setup();
    for (let slot = 0; slot < PLAYER.benchSize; slot++) {
      full.pool.take('gimli');
      full.player.bench[slot] = { id: 100 + slot, unitId: slot % 2 === 0 ? 'gimli' : 'legolas', star: 1, items: [] };
    }
    take(full.player, 'return-of-the-king');
    expect(full.player.waiting).toHaveLength(1);
    expect(recordOf(full.player, 'return-of-the-king').units).toEqual(full.player.waiting);
  });

  it('count each free reroll from Second Breakfast and the gold it saved, round after round', () => {
    const { player } = setup(10);
    take(player, 'beorns-honey');
    take(player, 'second-breakfast');
    player.startRound();
    expect(player.reroll().ok).toBe(true);
    expect(recordOf(player, 'second-breakfast')).toEqual({ ...empty('second-breakfast'), rerolls: 1, gold: SHOP.rerollCost });
    // A reroll paid for in gold isn't the Gift's.
    expect(player.reroll().ok).toBe(true);
    expect(player.gold).toBe(10 - SHOP.rerollCost);
    expect(recordOf(player, 'second-breakfast').rerolls).toBe(1);
    player.startRound();
    expect(player.reroll().ok).toBe(true);
    expect(recordOf(player, 'second-breakfast')).toEqual({ ...empty('second-breakfast'), rerolls: 2, gold: 2 * SHOP.rerollCost });
    expect(recordOf(player, 'beorns-honey')).toEqual(empty('beorns-honey'));
  });

  it('count The Road Goes Ever On’s XP each round, none before XP counts or at the top level', () => {
    const { player } = setup();
    hold(player, 'road-goes-ever-on');
    const xp = GIFTS['road-goes-ever-on'].economy!.xpPerRound!;
    player.level = 2;
    player.addRoundXp(XP.perRound);
    expect(recordOf(player, 'road-goes-ever-on').xp).toBe(0);
    player.level = 3;
    player.addRoundXp(XP.perRound);
    player.addRoundXp(XP.perRound);
    expect(recordOf(player, 'road-goes-ever-on').xp).toBe(2 * xp);
    expect([player.level, player.xp]).toEqual([4, 2 * (XP.perRound + xp) - XP.toLevel[4]!]);
    player.level = PLAYER.maxLevel;
    player.xp = 0;
    player.addRoundXp(XP.perRound);
    expect(recordOf(player, 'road-goes-ever-on').xp).toBe(2 * xp);
  });

  it('count Treasure of Erebor’s interest above the usual cap', () => {
    const extra = GIFTS['treasure-of-erebor'].economy!.maxInterest!;
    const gain = (gold: number) => {
      const { player } = setup(gold);
      take(player, 'treasure-of-erebor');
      player.collectIncome(0);
      return recordOf(player, 'treasure-of-erebor').gold;
    };
    expect(gain(10 * INCOME.maxInterest)).toBe(0);
    expect(gain(10 * (INCOME.maxInterest + 2))).toBe(2);
    expect(gain(10 * (INCOME.maxInterest + extra + 5))).toBe(extra);
    // It adds up over rounds.
    const { player } = setup(200);
    take(player, 'treasure-of-erebor');
    player.collectIncome(0);
    player.collectIncome(0);
    expect(recordOf(player, 'treasure-of-erebor').gold).toBe(2 * extra);
  });

  it('go with an eliminated player’s Gifts', () => {
    const { player } = setup();
    take(player, 'bilbos-purse');
    player.returnEverything();
    expect(player.giftRecords).toEqual([]);
  });

  it('grow through a game: picked in one round, The Road Goes Ever On adds its XP at the next', () => {
    const game = createGame({ seed: 5, players: 2 });
    skipTo(game, 2, 1);
    const p = playerOf(game, 0);
    p.giftOffer = ['road-goes-ever-on'];
    expect(game.act(0, { type: 'gift', option: 0 }).ok).toBe(true);
    expect(game.state.players[0]!.giftRecords).toEqual([empty('road-goes-ever-on')]);
    game.advance();
    expect(game.state.players[0]!.giftRecords).toEqual([{ ...empty('road-goes-ever-on'), xp: GIFTS['road-goes-ever-on'].economy!.xpPerRound }]);
  });
});
