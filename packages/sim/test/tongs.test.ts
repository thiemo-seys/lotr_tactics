// Smith's Tongs (docs/design.md section 6, Smith's Tongs; docs/game-spec.md sections 5, 7.7, 9.1,
// 9.3, 9.4, 9.7, 9.9, 9.12 and 10): a count on each player, not an item, each of which takes every
// item off one of the player's units with the `removeItems` action.

import { describe, expect, it } from 'vitest';
import { PVE_ROUNDS } from '../src/data/pve.js';
import { STARTING_KIT } from '../src/data/rounds.js';
import { createGame, type Action, type Game, type RoundReport } from '../src/game/game.js';
import { boardSlot, type OwnedUnit, type Place } from '../src/game/places.js';
import type { Player } from '../src/game/player.js';
import { checkAction } from '../src/game/rules.js';
import { field, giveItems, holdRing, playerOf, skipTo } from './fixtures.js';

const NO_TONGS = { ok: false, reason: "You have no Smith's Tongs." } as const;
const NO_UNIT = { ok: false, reason: 'There is no unit there.' } as const;
const NO_ITEMS = { ok: false, reason: 'That unit holds no items.' } as const;
const FIGHTING = { ok: false, reason: 'Units on the board are fighting.' } as const;

const removeItems = (from: Place): Action => ({ type: 'removeItems', from });

/**
 * A game at 2-2, a PvP round with no Gift offer, in planning, with every player's bench, board,
 * shop and items cleared and the given number of Smith's Tongs each.
 */
function planning(seed: number, tongs: number, players = 2): Game {
  const game = createGame({ seed, players });
  skipTo(game, 2, 2);
  for (const view of game.state.players) {
    const p = view as Player;
    p.returnEverything();
    p.tongs = tongs;
  }
  return game;
}

/** The unit at a place on a player's bench or board. */
function unitAt(game: Game, seat: number, place: Place): OwnedUnit | null {
  const p = game.state.players[seat]!;
  return ('bench' in place ? p.bench[place.bench] : p.board[boardSlot(place)]) ?? null;
}

/** What the players hold, copied, so a later change to the game doesn't change it. */
function holdings(game: Game, { ids = true, tongs = true } = {}) {
  const unit = (u: OwnedUnit | null) =>
    u === null ? null : { ...(ids ? { id: u.id } : {}), unitId: u.unitId, star: u.star, items: [...u.items] };
  return game.state.players.map((p) => ({
    ...(tongs ? { tongs: p.tongs } : {}),
    hp: p.hp,
    gold: p.gold,
    level: p.level,
    xp: p.xp,
    streak: p.streak,
    bench: p.bench.map(unit),
    board: p.board.map(unit),
    waiting: [...p.waiting],
    items: [...p.items],
    shop: [...p.shop],
    gifts: [...p.gifts],
    placement: p.placement,
  }));
}

/** Everything a refused action must leave as it was: the players, the One Ring and the Rings of Power's supply. */
function snapshot(game: Game) {
  const { state, holder, bearer, corruption, hobbitFights } = game.state.ring;
  const supply = (['narya', 'nenya', 'vilya', 'ring-of-the-seven', 'ring-of-the-nine'] as const).map((id) => game.state.ringSupply.count(id));
  return { players: holdings(game), ring: { state, holder, bearer, corruption, hobbitFights }, supply, phase: game.state.phase };
}

/**
 * Expects an action to be refused with `result`, by the game and by `checkAction` alike (the client
 * shows `checkAction`'s reason, game-spec section 12), and to change nothing (section 10).
 */
function expectRefused(game: Game, seat: number, action: Action, result: { ok: false; reason: string }): void {
  const before = snapshot(game);
  expect(checkAction(game.state.players[seat]!, game.state, action)).toEqual(result);
  expect(game.act(seat, action)).toEqual(result);
  expect(snapshot(game)).toEqual(before);
}

/**
 * Advances to the start of the given round (its planning or its Council), putting every player
 * back to 100 HP at each planning on the way so nobody is knocked out, and calling `each` there.
 */
function reach(game: Game, stage: number, round: number, each?: () => void): RoundReport[] {
  const reports: RoundReport[] = [];
  while (!(game.state.stage === stage && game.state.round === round)) {
    if (game.state.phase === 'planning') {
      for (const p of game.state.players) (p as Player).hp = 100;
      each?.();
    }
    const report = game.advance();
    if (report !== null) reports.push(report);
  }
  for (const p of game.state.players) (p as Player).hp = 100;
  return reports;
}

describe("Smith's Tongs in the starting kit", () => {
  it('give every player the kit\'s one, apart from their items', () => {
    // game-spec 9.1: STARTING_KIT.tongs is 1; section 5: a count apart from the items, and 7.7:
    // they aren't items, so the kit still leaves one item, the component.
    expect(STARTING_KIT.tongs).toBe(1);
    const game = createGame({ seed: 1, players: 8 });
    for (const p of game.state.players) {
      expect(p.tongs).toBe(1);
      expect(p.items).toHaveLength(1);
    }
  });
});

describe("Smith's Tongs in the 4-7 loot", () => {
  it('come only in the 4-7 loot, by the table', () => {
    // game-spec 9.7: `loot.tongs`, 0 where the table shows none.
    expect(Object.fromEntries(Object.entries(PVE_ROUNDS).map(([key, r]) => [key, r.loot.tongs]))).toEqual({
      '1-1': 0,
      '1-2': 0,
      '1-3': 0,
      '2-7': 0,
      '3-7': 0,
      '4-7': 1,
      '5-7': 0,
      later: 0,
    });
  });

  it('give every living player one when the fight phase ends, not before, and none to a player the fights knock out', () => {
    const game = createGame({ seed: 41, players: 3 });
    // Nobody uses theirs, so each keeps the kit's 1 through every round before 4-7 (no other PvE
    // round's loot has any, game-spec 9.7).
    reach(game, 4, 7, () => {
      for (const p of game.state.players) expect(p.tongs).toBe(1);
    });
    expect(game.state.type).toBe('pve');
    // Seat 2 fights the Watcher with an empty board and 1 HP: it loses, and takes at least stage
    // damage, so the fights knock it out (game-spec 9.9, steps 2 and 6).
    const out = playerOf(game, 2);
    out.returnEverything();
    out.tongs = 1;
    out.hp = 1;
    // Seat 0 spends theirs before the fights, so any they have during the fight phase came from the loot.
    playerOf(game, 0).tongs = 0;
    const report = game.fight();
    expect(report.eliminated).toEqual([2]);
    expect(game.state.phase).toBe('fight');
    // game-spec 9.4, step 5: the loot's Smith's Tongs are held back until the fight phase ends.
    expect(game.state.players.map((p) => p.tongs)).toEqual([0, 1, 1]);
    field(game, 0, 'gimli', { bench: 0 }, { items: ['blade'] });
    expectRefused(game, 0, removeItems({ bench: 0 }), NO_TONGS);
    expect(game.advance()).toBeNull();
    // game-spec 9.4, step 6: paid when the fight phase ends; 9.9, step 3: loot for players above
    // 0 HP; step 6: an eliminated player's Smith's Tongs are lost.
    expect(game.state.players.map((p) => p.tongs)).toEqual([1, 2, 0]);
    expect(out.placement).toBe(3);
    expect(game.act(2, removeItems({ bench: 0 })).ok).toBe(false);
  });

  it('are given too when advance() runs the 4-7 fights straight from planning', () => {
    const game = createGame({ seed: 42, players: 2 });
    reach(game, 4, 7);
    game.advance();
    expect([game.state.stage, game.state.round, game.state.phase]).toEqual([5, 1, 'planning']);
    expect(game.state.players.map((p) => p.tongs)).toEqual([2, 2]);
  });
});

describe("Smith's Tongs draw nothing", () => {
  /**
   * Runs `play` with the starting kit and the 4-7 loot giving no Smith's Tongs, as a game without
   * them. This relies on the game reading `STARTING_KIT.tongs` and `loot.tongs` from the data when
   * it gives them (CLAUDE.md, Conventions: numbers live in the data files).
   */
  function withoutTongs<T>(play: () => T): T {
    const kit = STARTING_KIT as unknown as { tongs: number };
    const loot = PVE_ROUNDS['4-7'].loot as unknown as { tongs: number };
    const saved = [kit.tongs, loot.tongs] as const;
    kit.tongs = 0;
    loot.tongs = 0;
    try {
      return play();
    } finally {
      kit.tongs = saved[0];
      loot.tongs = saved[1];
    }
  }

  /** Plays a 2-player game from creation to 6-1 by advancing, returning the start, every report and the end. */
  function play(seed: number) {
    const game = createGame({ seed, players: 2 });
    const start = { holdings: holdings(game, { tongs: false }), tongs: game.state.players.map((p) => p.tongs) };
    const reports = reach(game, 6, 1);
    return { game, start, reports, end: holdings(game, { tongs: false }), tongs: game.state.players.map((p) => p.tongs) };
  }

  it('in the starting kit and the 4-7 loot: every generator draws the same as in a game without them', () => {
    // game-spec 7.7 and 9.1: getting them draws nothing from any generator; 9.7: the loot's
    // Smith's Tongs draw nothing. So the kits, shops, fights, loot and Councils all come out the
    // same, round by round, and only the count differs.
    const seed = 43;
    const withThem = play(seed);
    const without = withoutTongs(() => play(seed));
    // The game without them really had none.
    expect(without.start.tongs).toEqual([0, 0]);
    expect(without.tongs).toEqual([0, 0]);
    expect(withThem.start.tongs).toEqual([1, 1]);
    expect(withThem.tongs).toEqual([2, 2]);
    expect(withThem.start.holdings).toEqual(without.start.holdings);
    expect(withThem.reports).toEqual(without.reports);
    expect(withThem.end).toEqual(without.end);
  });

  it('when used: taking the items off and giving them back plays on as if nothing had happened', () => {
    // game-spec 7.7: taking items off draws nothing, and giving them back in the order they came
    // off puts the unit's items back as they were (a combined item, then a lone component after it,
    // which has no lone component to combine with).
    const set = (game: Game) => {
      const p = playerOf(game, 0);
      p.level = 1;
      field(game, 0, 'gimli', { col: 3, row: 3 }, { items: ['anduril', 'blade'] });
      field(game, 1, 'legolas', { col: 3, row: 3 });
    };
    const used = planning(44, 1);
    const unused = planning(44, 1);
    set(used);
    set(unused);
    expect(used.act(0, removeItems({ col: 3, row: 3 }))).toEqual({ ok: true });
    expect(used.act(0, { type: 'equip', item: 0, to: { col: 3, row: 3 } })).toEqual({ ok: true });
    expect(used.act(0, { type: 'equip', item: 0, to: { col: 3, row: 3 } })).toEqual({ ok: true });
    expect(unitAt(used, 0, { col: 3, row: 3 })!.items).toEqual(['anduril', 'blade']);
    const reports = (game: Game) => [game.advance(), game.advance(), game.advance()];
    expect(reports(used)).toEqual(reports(unused));
    // The test units' ids differ between the two games (fixtures.ts), so they are left out.
    expect(holdings(used, { ids: false, tongs: false })).toEqual(holdings(unused, { ids: false, tongs: false }));
    expect([used.state.players[0]!.tongs, unused.state.players[0]!.tongs]).toEqual([0, 1]);
  });
});

describe("taking items off with Smith's Tongs", () => {
  it('sends every item a board unit holds to the end of the player\'s items, in order, and leaves the unit where it is', () => {
    const game = planning(45, 2);
    const p = playerOf(game, 0);
    giveItems(game, 0, 'bow');
    // A Ring of Power, a combined item and a lone component, in an order that isn't any sorted one.
    const id = field(game, 0, 'gimli', { col: 3, row: 3 }, { items: ['narya', 'anduril', 'blade'] });
    const pool = game.state.pool.count('gimli');
    expect(checkAction(p, game.state, removeItems({ col: 3, row: 3 }))).toEqual({ ok: true });
    expect(game.act(0, removeItems({ col: 3, row: 3 }))).toEqual({ ok: true });
    // game-spec 7.7, step 2: to the end of the player's items, in the order the unit held them:
    // the combined item whole, the lone component as a component, the Ring of Power like any item.
    expect(p.items).toEqual(['bow', 'narya', 'anduril', 'blade']);
    // Step 3: the unit keeps its place and its id, and holds nothing; one Smith's Tongs is spent.
    expect(unitAt(game, 0, { col: 3, row: 3 })).toEqual({ id, unitId: 'gimli', star: 1, items: [] });
    expect(p.tongs).toBe(1);
    // The unit's copies stay with it, and Narya moves to the player's items, not back to the supply (9.12).
    expect(game.state.pool.count('gimli')).toBe(pool);
    expect(game.state.ringSupply.count('narya')).toBe(0);
    expect(p.ringsOfPower()).toEqual(['narya']);
  });

  it('works on a bench unit during planning, and on a 2★ unit, combined items whole and a lone component as a component', () => {
    const game = planning(46, 1);
    const p = playerOf(game, 0);
    giveItems(game, 0, 'cloak');
    const id = field(game, 0, 'legolas', { bench: 4 }, { star: 2, items: ['bow', 'galadhrim-bow'] });
    expect(game.act(0, removeItems({ bench: 4 }))).toEqual({ ok: true });
    // The player's two components stay two components: nothing combines unless the player asks (7.7).
    expect(p.items).toEqual(['cloak', 'bow', 'galadhrim-bow']);
    expect(p.bench[4]).toEqual({ id, unitId: 'legolas', star: 2, items: [] });
    expect(p.bench.filter((u) => u !== null)).toHaveLength(1);
    expect(p.tongs).toBe(0);
  });

  it("leaves the One Ring on its bearer, and a bearer with no other item holds none", () => {
    const game = planning(47, 2);
    const p = playerOf(game, 0);
    const frodo = field(game, 0, 'frodo', { col: 3, row: 3 }, { items: ['blade'] });
    const ring = holdRing(game, 0, frodo, 3);
    expect(game.act(0, removeItems({ col: 3, row: 3 }))).toEqual({ ok: true });
    // game-spec 7.7, step 3: the unit keeps the One Ring (9.11), which never goes to the items.
    expect(p.items).toEqual(['blade']);
    expect([ring.state, ring.holder, ring.bearer, ring.corruption]).toEqual(['held', 0, frodo, 3]);
    expect(p.tongs).toBe(1);
    // Step 1: the One Ring isn't one of a unit's items, so Frodo now holds none.
    expectRefused(game, 0, removeItems({ col: 3, row: 3 }), NO_ITEMS);
    expect(p.tongs).toBe(1);
  });

  it('takes a Ring of Power off like any other item, so another unit can wear it', () => {
    const game = planning(48, 1);
    const p = playerOf(game, 0);
    field(game, 0, 'gimli', { bench: 0 }, { items: ['ring-of-the-seven'] });
    field(game, 0, 'dain', { bench: 1 });
    expect(game.act(0, removeItems({ bench: 0 }))).toEqual({ ok: true });
    expect(p.items).toEqual(['ring-of-the-seven']);
    expect(game.act(0, { type: 'equip', item: 0, to: { bench: 1 } })).toEqual({ ok: true });
    expect(p.bench[1]!.items).toEqual(['ring-of-the-seven']);
    expect(p.bench[0]!.items).toEqual([]);
  });
});

describe("taking items off refused", () => {
  it('gives the reasons in the order of game-spec 7.7, step 1, and changes nothing', () => {
    const game = planning(49, 0);
    const p = playerOf(game, 0);
    field(game, 0, 'gimli', { bench: 0 }, { items: ['blade'] });
    field(game, 0, 'legolas', { bench: 1 });
    field(game, 0, 'sam', { col: 3, row: 3 }, { items: ['anduril'] });
    // With none, that is the reason whatever is at the place: a unit with items, a unit without,
    // an empty bench slot or board place.
    for (const from of [{ bench: 0 }, { bench: 1 }, { bench: 2 }, { col: 3, row: 3 }, { col: 0, row: 0 }]) {
      expectRefused(game, 0, removeItems(from), NO_TONGS);
    }
    p.tongs = 1;
    // Then an empty place, then a unit that holds no items.
    expectRefused(game, 0, removeItems({ bench: 2 }), NO_UNIT);
    expectRefused(game, 0, removeItems({ col: 0, row: 0 }), NO_UNIT);
    expectRefused(game, 0, removeItems({ bench: 1 }), NO_ITEMS);
    expect(p.tongs).toBe(1);
  });

  it('refuses places off the bench and the board, changing nothing', () => {
    const game = planning(50, 1);
    field(game, 0, 'gimli', { bench: 0 }, { items: ['blade'] });
    // game-spec section 10: an action that isn't allowed returns ok: false and changes nothing.
    // The reason for a place that doesn't exist isn't given, so only the refusal is checked.
    for (const from of [{ bench: 9 }, { bench: -1 }, { bench: 0.5 }, { col: 7, row: 0 }, { col: 0, row: 4 }, null as never]) {
      const before = snapshot(game);
      expect(game.act(0, removeItems(from)).ok).toBe(false);
      expect(snapshot(game)).toEqual(before);
    }
  });

  it('refuses during a Council, which is not planning', () => {
    // design.md section 6: only whenever the player could give that unit an item, during planning
    // or while the fights play; game-spec 9.6: a Council has picks only.
    const game = createGame({ seed: 51, players: 2 });
    skipTo(game, 2, 4);
    expect(game.state.phase).toBe('council');
    playerOf(game, 0).tongs = 1;
    field(game, 0, 'gimli', { bench: 8 }, { items: ['blade'] });
    const before = snapshot(game);
    expect(game.act(0, removeItems({ bench: 8 })).ok).toBe(false);
    expect(snapshot(game)).toEqual(before);
  });
});

describe("Smith's Tongs while the fights play", () => {
  it('take items off a bench unit, but not a board unit, until the fight phase ends', () => {
    const game = planning(52, 2);
    const p = playerOf(game, 0);
    // A full board for level 1, so the fights don't fill it from the bench (game-spec 7.6).
    p.level = 1;
    const gimli = field(game, 0, 'gimli', { col: 3, row: 3 }, { items: ['anduril', 'blade'] });
    const legolas = field(game, 0, 'legolas', { bench: 0 }, { items: ['galadhrim-bow'] });
    game.fight();
    expect(game.state.phase).toBe('fight');
    // game-spec 9.4, step 6: Smith's Tongs that touch a board place fail.
    expectRefused(game, 0, removeItems({ col: 3, row: 3 }), FIGHTING);
    expect(p.tongs).toBe(2);
    // On the bench they work as in planning.
    expect(checkAction(p, game.state, removeItems({ bench: 0 }))).toEqual({ ok: true });
    expect(game.act(0, removeItems({ bench: 0 }))).toEqual({ ok: true });
    expect(p.items).toEqual(['galadhrim-bow']);
    expect(p.bench[0]).toEqual({ id: legolas, unitId: 'legolas', star: 1, items: [] });
    expect(p.tongs).toBe(1);
    // Once the fight phase ends, the board unit's items can come off.
    game.advance();
    expect(game.state.phase).toBe('planning');
    expect(game.act(0, removeItems({ col: 3, row: 3 }))).toEqual({ ok: true });
    expect(p.items).toEqual(['galadhrim-bow', 'anduril', 'blade']);
    expect(unitAt(game, 0, { col: 3, row: 3 })).toEqual({ id: gimli, unitId: 'gimli', star: 1, items: [] });
    expect(p.tongs).toBe(0);
  });

  it('can be used by a player the fights knock out until the fight phase ends, and are gone once they are out', () => {
    const game = planning(53, 1, 3);
    // Every fight is between empty boards or against one, so seat 2 at 1 HP loses or draws and is
    // knocked out (game-spec 9.9, steps 2 and 6).
    const out = playerOf(game, 2);
    out.hp = 1;
    const report = game.fight();
    expect(report.eliminated).toEqual([2]);
    // A unit on the bench since the fights started, as one bought now would be.
    field(game, 2, 'gimli', { bench: 0 }, { items: ['blade', 'ring-of-the-nine'] });
    expect(game.act(2, removeItems({ bench: 0 }))).toEqual({ ok: true });
    expect(out.items).toEqual(['blade', 'ring-of-the-nine']);
    expect(out.tongs).toBe(0);
    out.tongs = 3;
    game.advance();
    // game-spec 9.9, step 6: an eliminated player's Smith's Tongs are lost.
    expect(out.placement).not.toBeNull();
    expect(out.tongs).toBe(0);
    expect(game.act(2, removeItems({ bench: 0 })).ok).toBe(false);
  });
});
