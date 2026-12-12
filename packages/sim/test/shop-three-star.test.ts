import { describe, expect, it } from 'vitest';
import { POOL_COPIES, SHOP } from '../src/data/economy.js';
import { UNITS, type Cost, type UnitId } from '../src/data/units.js';
import { createGame, type Game } from '../src/game/game.js';
import { boardSlot, type OwnedUnit, type Place } from '../src/game/places.js';
import { Player } from '../src/game/player.js';
import { Pool, UNIT_IDS, copiesIn } from '../src/game/pool.js';
import { createRng, pickWeighted, type Rng } from '../src/rng.js';
import type { Star } from '../src/types.js';
import { field, holdRing, playerOf, poolOf, skipTo } from './fixtures.js';

const COSTS: Cost[] = [1, 2, 3, 4, 5];
const SHOP_SEED = 1;
const GIFT_SEED = 2;
const GAME_SEED = 7;
const ON_BENCH: Place = { bench: 0 };
const ON_BOARD: Place = { col: 3, row: 0 };

const unitsOfCost = (cost: Cost) => UNIT_IDS.filter((id) => UNITS[id].cost === cost);

function drawsUsed(rng: Rng, seed: number): number {
  const next = rng();
  const reference = createRng(seed);
  for (let n = 0; n < 1000; n++) if (reference() === next) return n;
  return -1;
}

function emptyPoolBut(pool: Pool, keep: readonly UnitId[], costs: readonly Cost[] = COSTS): void {
  for (const id of UNIT_IDS) if (costs.includes(UNITS[id].cost) && !keep.includes(id)) pool.take(id, pool.count(id));
}

function setup(level: number) {
  const pool = new Pool();
  let nextId = 0;
  const shopRng = createRng(SHOP_SEED);
  const giftRng = createRng(GIFT_SEED);
  const player = new Player(0, { pool, nextUnitId: () => nextId++ }, shopRng, giftRng);
  player.level = level;
  player.gold = 1000;
  const own = (unitId: UnitId, star: Star, place: Place = ON_BENCH): void => {
    pool.take(unitId, copiesIn(star));
    const unit: OwnedUnit = { id: nextId++, unitId, star, items: [] };
    if ('bench' in place) player.bench[place.bench] = unit;
    else player.board[boardSlot(place)] = unit;
  };
  return { pool, player, shopRng, giftRng, own };
}

function modelRoll(counts: Map<UnitId, number>, level: number, leftOut: ReadonlySet<UnitId>, rng: Rng): (UnitId | null)[] {
  const offerable = (id: UnitId) => (leftOut.has(id) ? 0 : counts.get(id)!);
  return Array.from({ length: SHOP.size }, () => {
    const costWeights = COSTS.map((cost) => (unitsOfCost(cost).some((id) => offerable(id) > 0) ? SHOP.odds[level - 1]![cost - 1]! : 0));
    const costIndex = pickWeighted(rng, costWeights);
    if (costIndex < 0) return null;
    const ids = unitsOfCost(COSTS[costIndex]!);
    const unitId = ids[pickWeighted(rng, ids.map(offerable))]!;
    counts.set(unitId, counts.get(unitId)! - 1);
    return unitId;
  });
}

function countsBeforeReroll(pool: Pool, player: Player): Map<UnitId, number> {
  const counts = new Map(UNIT_IDS.map((id) => [id, pool.count(id)]));
  for (const id of player.shop) if (id !== null) counts.set(id, counts.get(id)! + 1);
  return counts;
}

function clearShops(game: Game): void {
  for (const view of game.state.players) {
    const shop = (view as Player).shop;
    shop.forEach((id, slot) => {
      if (id !== null) poolOf(game).put(id);
      shop[slot] = null;
    });
  }
}

function emptyBenchesAndBoards(game: Game): void {
  for (const view of game.state.players) {
    const p = view as Player;
    for (const row of [p.bench, p.board]) {
      row.forEach((unit, slot) => {
        if (unit !== null) poolOf(game).put(unit.unitId, copiesIn(unit.star));
        row[slot] = null;
      });
    }
    for (const id of p.waiting.splice(0)) poolOf(game).put(id);
  }
}

function setShop(game: Game, seat: number, slot: number, unitId: UnitId): void {
  poolOf(game).take(unitId);
  playerOf(game, seat).shop[slot] = unitId;
}

function ownedAt(p: Player, unitId: UnitId, star: Star): number {
  return [...p.bench, ...p.board].filter((u) => u !== null && u.unitId === unitId && u.star === star).length;
}

function copiesInGame(game: Game, unitId: UnitId): number {
  let total = game.state.pool.count(unitId);
  for (const view of game.state.players) {
    const p = view as Player;
    total += p.shop.filter((id) => id === unitId).length;
    total += p.waiting.filter((id) => id === unitId).length;
    for (const unit of [...p.bench, ...p.board]) if (unit !== null && unit.unitId === unitId) total += copiesIn(unit.star);
  }
  return total;
}

const allOf = (unitId: UnitId | null) => new Array<UnitId | null>(SHOP.size).fill(unitId);

function newGame(): Game {
  const game = createGame({ seed: GAME_SEED, players: 2 });
  game.grantGold(0, 500);
  game.grantGold(1, 500);
  return game;
}

describe('a 3★ leaves its owner\'s shop (game-spec 6.2, design 8 Shop)', () => {
  it.each<[string, Place]>([
    ['bench', ON_BENCH],
    ['board', ON_BOARD],
  ])('is never in the rerolls or refreshes of a player who owns it on the %s, while the other player is offered it', (_where, place) => {
    const game = newGame();
    emptyBenchesAndBoards(game);
    clearShops(game);
    emptyPoolBut(poolOf(game), ['hama', 'beregond']);
    field(game, 0, 'hama', place, { star: 3 });
    expect(game.state.players[0]!.level).toBe(2);
    expect(SHOP.odds[2 - 1]).toEqual([100, 0, 0, 0, 0]);
    const seen: (UnitId | null)[] = [];
    for (let i = 0; i < 30; i++) {
      expect(game.act(0, { type: 'reroll' })).toEqual({ ok: true });
      expect(game.state.players[0]!.shop).toEqual(allOf('beregond'));
      expect(game.act(1, { type: 'reroll' })).toEqual({ ok: true });
      seen.push(...game.state.players[1]!.shop);
      expect(copiesInGame(game, 'hama')).toBe(POOL_COPIES[1]);
    }
    expect(seen).toContain('hama');
    game.advance();
    expect([game.state.stage, game.state.round, game.state.phase]).toEqual([1, 2, 'planning']);
    expect(ownedAt(playerOf(game, 0), 'hama', 3)).toBe(1);
    expect(game.state.players[0]!.shop).toEqual(allOf('beregond'));
    expect(copiesInGame(game, 'hama')).toBe(POOL_COPIES[1]);
  });

  it('leaves copies already in the shop when the 3★ forms there until the next roll, and they can be bought', () => {
    const game = newGame();
    emptyBenchesAndBoards(game);
    clearShops(game);
    emptyPoolBut(poolOf(game), ['hama', 'beregond']);
    field(game, 0, 'hama', { bench: 0 }, { star: 2 });
    field(game, 0, 'hama', { bench: 1 }, { star: 2 });
    field(game, 0, 'hama', { bench: 2 });
    field(game, 0, 'hama', { bench: 3 });
    setShop(game, 0, 0, 'hama');
    setShop(game, 0, 1, 'hama');
    setShop(game, 0, 2, 'beregond');
    const p = playerOf(game, 0);
    expect(game.act(0, { type: 'buy', slot: 0 })).toEqual({ ok: true });
    expect(ownedAt(p, 'hama', 3)).toBe(1);
    expect(p.shop).toEqual([null, 'hama', 'beregond', null, null]);
    expect(game.act(0, { type: 'buy', slot: 1 })).toEqual({ ok: true });
    expect(ownedAt(p, 'hama', 3)).toBe(1);
    expect(ownedAt(p, 'hama', 1)).toBe(1);
    expect(p.shop).toEqual([null, null, 'beregond', null, null]);
    expect(game.act(0, { type: 'reroll' })).toEqual({ ok: true });
    expect(p.shop).toEqual(allOf('beregond'));
    expect(copiesInGame(game, 'hama')).toBe(POOL_COPIES[1]);
  });

  it('offers the unit again from the next roll once the 3★ is sold, and a cost with only its copies leaves the slots empty until then', () => {
    const game = newGame();
    emptyBenchesAndBoards(game);
    clearShops(game);
    emptyPoolBut(poolOf(game), ['hama']);
    field(game, 0, 'hama', ON_BENCH, { star: 3 });
    expect(game.state.pool.count('hama')).toBe(POOL_COPIES[1] - 9);
    expect(game.act(0, { type: 'reroll' })).toEqual({ ok: true });
    expect(game.state.players[0]!.shop).toEqual(allOf(null));
    expect(game.act(0, { type: 'sell', from: ON_BENCH })).toEqual({ ok: true });
    expect(game.state.players[0]!.shop).toEqual(allOf(null));
    expect(game.act(0, { type: 'reroll' })).toEqual({ ok: true });
    expect(game.state.players[0]!.shop).toEqual(allOf('hama'));
    expect(game.state.pool.count('hama')).toBe(POOL_COPIES[1] - SHOP.size);
  });

  it('offers the unit again from the next roll once the 3★ is Consumed as the One Ring\'s bearer (9.11)', () => {
    const game = newGame();
    emptyBenchesAndBoards(game);
    clearShops(game);
    emptyPoolBut(poolOf(game), ['hama']);
    const bearer = field(game, 0, 'hama', ON_BENCH, { star: 3 });
    holdRing(game, 0, bearer, 9);
    expect(game.act(0, { type: 'reroll' })).toEqual({ ok: true });
    expect(game.state.players[0]!.shop).toEqual(allOf(null));
    game.advance();
    expect([game.state.stage, game.state.round, game.state.phase]).toEqual([1, 2, 'planning']);
    expect(game.state.ring.state).toBe('waiting');
    expect(ownedAt(playerOf(game, 0), 'hama', 3)).toBe(0);
    expect(game.state.players[0]!.shop).toEqual(allOf('hama'));
    expect(copiesInGame(game, 'hama')).toBe(POOL_COPIES[1]);
  });

  it('while the fights play, leaves out nothing for a 3★ waiting to merge with board copies, until the fight phase ends (7.3, 9.4)', () => {
    const game = newGame();
    emptyBenchesAndBoards(game);
    clearShops(game);
    emptyPoolBut(poolOf(game), ['hama']);
    field(game, 0, 'hama', { col: 2, row: 0 }, { star: 2 });
    field(game, 0, 'hama', { col: 4, row: 0 }, { star: 2 });
    field(game, 0, 'hama', { bench: 0 });
    field(game, 0, 'hama', { bench: 1 });
    setShop(game, 0, 0, 'hama');
    const p = playerOf(game, 0);
    game.fight();
    expect(game.state.phase).toBe('fight');
    expect(game.act(0, { type: 'buy', slot: 0 })).toEqual({ ok: true });
    expect(ownedAt(p, 'hama', 2)).toBe(3);
    expect(ownedAt(p, 'hama', 3)).toBe(0);
    expect(game.act(0, { type: 'reroll' })).toEqual({ ok: true });
    expect(p.shop).toEqual(allOf('hama'));
    expect(game.advance()).toBeNull();
    expect([game.state.stage, game.state.round, game.state.phase]).toEqual([1, 2, 'planning']);
    expect(ownedAt(p, 'hama', 3)).toBe(1);
    expect(p.shop).toEqual(allOf(null));
    expect(copiesInGame(game, 'hama')).toBe(POOL_COPIES[1]);
  });

  it('gives a cost whose only copies in the pool are of the 3★ no weight, so every slot takes the other cost', () => {
    const { pool, player, own } = setup(3);
    emptyPoolBut(pool, ['hama'], [1]);
    own('hama', 3);
    expect(SHOP.odds[3 - 1]).toEqual([75, 25, 0, 0, 0]);
    for (let i = 0; i < 20; i++) {
      expect(player.reroll()).toEqual({ ok: true });
      expect(player.shop.every((id) => id !== null && UNITS[id].cost === 2)).toBe(true);
    }
    expect(pool.count('hama')).toBe(POOL_COPIES[1] - 9);
  });

  it('keeps a cost\'s odds while it has another copy the player can be offered', () => {
    const { pool, player, own } = setup(3);
    emptyPoolBut(pool, ['hama', 'beregond'], [1]);
    own('hama', 3);
    const rolls = 2000;
    player.gold = rolls * SHOP.rerollCost;
    let oneCost = 0;
    for (let i = 0; i < rolls; i++) {
      expect(player.reroll()).toEqual({ ok: true });
      for (const id of player.shop) {
        expect(id).not.toBe('hama');
        if (id !== null && UNITS[id].cost === 1) oneCost++;
      }
    }
    expect(Math.abs((100 * oneCost) / (rolls * SHOP.size) - SHOP.odds[3 - 1]![0]!)).toBeLessThan(2);
  });
});

describe('a roll\'s draws with a 3★ owned (game-spec 6.2, Only the weights change)', () => {
  it('draws two numbers for each filled slot and none for an empty one', () => {
    const { pool, player, shopRng, own } = setup(2);
    emptyPoolBut(pool, ['hama', 'beregond'], [1]);
    pool.take('beregond', POOL_COPIES[1] - 2);
    own('hama', 3);
    expect(player.reroll()).toEqual({ ok: true });
    expect(player.shop).toEqual(['beregond', 'beregond', null, null, null]);
    expect(drawsUsed(shopRng, SHOP_SEED)).toBe(2 * 2);
  });

  it('draws nothing when every slot is empty for want of a copy the player can be offered', () => {
    const { pool, player, shopRng, own } = setup(2);
    emptyPoolBut(pool, ['hama'], [1]);
    own('hama', 3, ON_BOARD);
    expect(player.reroll()).toEqual({ ok: true });
    expect(player.shop).toEqual(allOf(null));
    expect(drawsUsed(shopRng, SHOP_SEED)).toBe(0);
  });

  it('draws the same numbers as a pool without the 3★\'s copies would', () => {
    const owned = setup(5);
    owned.own('hama', 3);
    owned.own('eomer', 3, ON_BOARD);
    const soldOut = setup(5);
    soldOut.pool.take('hama', soldOut.pool.count('hama'));
    soldOut.pool.take('eomer', soldOut.pool.count('eomer'));
    for (let i = 0; i < 30; i++) {
      owned.player.reroll();
      soldOut.player.reroll();
      expect(owned.player.shop).toEqual(soldOut.player.shop);
    }
    expect(owned.pool.count('hama')).toBe(POOL_COPIES[1] - 9);
    expect(owned.pool.count('eomer')).toBe(POOL_COPIES[3] - 9);
  });

  it.each<[string, UnitId[]]>([
    ['no 3★', []],
    ['3★ units', ['hama', 'eomer']],
  ])('rolls as the steps of 6.2 say, with %s owned', (_name, threeStars) => {
    const { pool, player, own } = setup(7);
    threeStars.forEach((id, i) => own(id, 3, { bench: i }));
    const reference = createRng(SHOP_SEED);
    for (let i = 0; i < 30; i++) {
      const expected = modelRoll(countsBeforeReroll(pool, player), 7, new Set(threeStars), reference);
      expect(player.reroll()).toEqual({ ok: true });
      expect(player.shop).toEqual(expected);
    }
  });
});

describe('Councils leave nothing out (game-spec 9.6)', () => {
  it('offer a unit a player owns at 3★, in that player\'s own Council, which they can pick', () => {
    const game = createGame({ seed: GAME_SEED, players: 2 });
    skipTo(game, 2, 3);
    emptyBenchesAndBoards(game);
    clearShops(game);
    emptyPoolBut(poolOf(game), ['hama']);
    field(game, 0, 'hama', ON_BENCH, { star: 3 });
    expect(game.state.pool.count('hama')).toBe(POOL_COPIES[1] - 9);
    game.advance();
    expect([game.state.stage, game.state.round, game.state.phase]).toEqual([2, 4, 'council']);
    const council = game.state.council!;
    expect(council.options.map((o) => o.unitId)).toEqual(new Array<UnitId>(9).fill('hama'));
    expect(council.groups[council.group]).toContain(0);
    expect(game.act(0, { type: 'pick', option: 0 })).toEqual({ ok: true });
    expect(ownedAt(playerOf(game, 0), 'hama', 3)).toBe(1);
    expect(ownedAt(playerOf(game, 0), 'hama', 1)).toBe(1);
  });
});

describe('Gift units leave out the player\'s 3★ units (game-spec 9.10)', () => {
  const take = (player: Player, gift: 'muster-of-rohan') => {
    player.giftOffer = [gift];
    expect(player.pickGift(0)).toEqual({ ok: true });
  };
  const unitsOf = (player: Player) => player.giftRecords.find((r) => r.gift === 'muster-of-rohan')!.units;

  it.each<[string, Place]>([
    ['bench', ON_BENCH],
    ['board', ON_BOARD],
  ])('never give a unit the player owns at 3★ on the %s', (_where, place) => {
    const { pool, player, own } = setup(5);
    emptyPoolBut(pool, ['eomer', 'boromir'], [3]);
    pool.take('boromir', POOL_COPIES[3] - 2);
    own('eomer', 3, place);
    take(player, 'muster-of-rohan');
    expect(unitsOf(player)).toEqual(['boromir', 'boromir']);
    expect(pool.count('eomer')).toBe(POOL_COPIES[3] - 9);
    expect(pool.count('boromir')).toBe(0);
  });

  it('fall back to the next lower cost when the Gift\'s cost has no other copies', () => {
    const { pool, player, own } = setup(5);
    emptyPoolBut(pool, ['eomer'], [3]);
    own('eomer', 3);
    take(player, 'muster-of-rohan');
    const units = unitsOf(player);
    expect(units).toHaveLength(2);
    expect(units.map((id) => UNITS[id].cost)).toEqual([2, 2]);
    expect(pool.count('eomer')).toBe(POOL_COPIES[3] - 9);
  });

  it('leave a 3★ the first of Muster of Rohan\'s units makes out of the second', () => {
    const { pool, player, own } = setup(5);
    emptyPoolBut(pool, ['eomer'], [3]);
    own('eomer', 2, { bench: 0 });
    own('eomer', 2, { bench: 1 });
    own('eomer', 1, { bench: 2 });
    own('eomer', 1, { bench: 3 });
    take(player, 'muster-of-rohan');
    const units = unitsOf(player);
    expect(units[0]).toBe('eomer');
    expect(UNITS[units[1]!].cost).toBe(2);
    expect(ownedAt(player, 'eomer', 3)).toBe(1);
    expect(ownedAt(player, units[1]!, 1)).toBe(1);
    expect(pool.count('eomer')).toBe(POOL_COPIES[3] - 9);
  });

  it('give no unit, and draw nothing, when no cost has a copy the player can be offered', () => {
    const { pool, player, giftRng, own } = setup(5);
    emptyPoolBut(pool, ['eomer']);
    own('eomer', 3);
    take(player, 'muster-of-rohan');
    expect(unitsOf(player)).toEqual([]);
    expect(player.bench.filter((u) => u !== null).map((u) => [u.unitId, u.star])).toEqual([['eomer', 3]]);
    expect(player.waiting).toEqual([]);
    expect(pool.count('eomer')).toBe(POOL_COPIES[3] - 9);
    expect(drawsUsed(giftRng, GIFT_SEED)).toBe(0);
  });
});
