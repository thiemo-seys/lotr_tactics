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

function unitAt(game: Game, seat: number, place: Place): OwnedUnit | null {
  const p = game.state.players[seat]!;
  return ('bench' in place ? p.bench[place.bench] : p.board[boardSlot(place)]) ?? null;
}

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

function snapshot(game: Game) {
  const { state, holder, bearer, corruption, hobbitFights } = game.state.ring;
  const supply = (['narya', 'nenya', 'vilya', 'ring-of-the-seven', 'ring-of-the-nine'] as const).map((id) => game.state.ringSupply.count(id));
  return { players: holdings(game), ring: { state, holder, bearer, corruption, hobbitFights }, supply, phase: game.state.phase };
}

function expectRefused(game: Game, seat: number, action: Action, result: { ok: false; reason: string }): void {
  const before = snapshot(game);
  expect(checkAction(game.state.players[seat]!, game.state, action)).toEqual(result);
  expect(game.act(seat, action)).toEqual(result);
  expect(snapshot(game)).toEqual(before);
}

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
    reach(game, 4, 7, () => {
      for (const p of game.state.players) expect(p.tongs).toBe(1);
    });
    expect(game.state.type).toBe('pve');
    const out = playerOf(game, 2);
    out.returnEverything();
    out.tongs = 1;
    out.hp = 1;
    playerOf(game, 0).tongs = 0;
    const report = game.fight();
    expect(report.eliminated).toEqual([2]);
    expect(game.state.phase).toBe('fight');
    expect(game.state.players.map((p) => p.tongs)).toEqual([0, 1, 1]);
    field(game, 0, 'gimli', { bench: 0 }, { items: ['blade'] });
    expectRefused(game, 0, removeItems({ bench: 0 }), NO_TONGS);
    expect(game.advance()).toBeNull();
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

  function play(seed: number) {
    const game = createGame({ seed, players: 2 });
    const start = { holdings: holdings(game, { tongs: false }), tongs: game.state.players.map((p) => p.tongs) };
    const reports = reach(game, 6, 1);
    return { game, start, reports, end: holdings(game, { tongs: false }), tongs: game.state.players.map((p) => p.tongs) };
  }

  it('in the starting kit and the 4-7 loot: every generator draws the same as in a game without them', () => {
    const seed = 43;
    const withThem = play(seed);
    const without = withoutTongs(() => play(seed));
    expect(without.start.tongs).toEqual([0, 0]);
    expect(without.tongs).toEqual([0, 0]);
    expect(withThem.start.tongs).toEqual([1, 1]);
    expect(withThem.tongs).toEqual([2, 2]);
    expect(withThem.start.holdings).toEqual(without.start.holdings);
    expect(withThem.reports).toEqual(without.reports);
    expect(withThem.end).toEqual(without.end);
  });

  it('when used: taking the items off and giving them back plays on as if nothing had happened', () => {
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
    expect(holdings(used, { ids: false, tongs: false })).toEqual(holdings(unused, { ids: false, tongs: false }));
    expect([used.state.players[0]!.tongs, unused.state.players[0]!.tongs]).toEqual([0, 1]);
  });
});

describe("taking items off with Smith's Tongs", () => {
  it('sends every item a board unit holds to the end of the player\'s items, in order, and leaves the unit where it is', () => {
    const game = planning(45, 2);
    const p = playerOf(game, 0);
    giveItems(game, 0, 'bow');
    const id = field(game, 0, 'gimli', { col: 3, row: 3 }, { items: ['narya', 'anduril', 'blade'] });
    const pool = game.state.pool.count('gimli');
    expect(checkAction(p, game.state, removeItems({ col: 3, row: 3 }))).toEqual({ ok: true });
    expect(game.act(0, removeItems({ col: 3, row: 3 }))).toEqual({ ok: true });
    expect(p.items).toEqual(['bow', 'narya', 'anduril', 'blade']);
    expect(unitAt(game, 0, { col: 3, row: 3 })).toEqual({ id, unitId: 'gimli', star: 1, items: [] });
    expect(p.tongs).toBe(1);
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
    expect(p.items).toEqual(['blade']);
    expect([ring.state, ring.holder, ring.bearer, ring.corruption]).toEqual(['held', 0, frodo, 3]);
    expect(p.tongs).toBe(1);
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
    for (const from of [{ bench: 0 }, { bench: 1 }, { bench: 2 }, { col: 3, row: 3 }, { col: 0, row: 0 }]) {
      expectRefused(game, 0, removeItems(from), NO_TONGS);
    }
    p.tongs = 1;
    expectRefused(game, 0, removeItems({ bench: 2 }), NO_UNIT);
    expectRefused(game, 0, removeItems({ col: 0, row: 0 }), NO_UNIT);
    expectRefused(game, 0, removeItems({ bench: 1 }), NO_ITEMS);
    expect(p.tongs).toBe(1);
  });

  it('refuses places off the bench and the board, changing nothing', () => {
    const game = planning(50, 1);
    field(game, 0, 'gimli', { bench: 0 }, { items: ['blade'] });
    for (const from of [{ bench: 9 }, { bench: -1 }, { bench: 0.5 }, { col: 7, row: 0 }, { col: 0, row: 4 }, null as never]) {
      const before = snapshot(game);
      expect(game.act(0, removeItems(from)).ok).toBe(false);
      expect(snapshot(game)).toEqual(before);
    }
  });

  it('refuses during a Council, which is not planning', () => {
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
    p.level = 1;
    const gimli = field(game, 0, 'gimli', { col: 3, row: 3 }, { items: ['anduril', 'blade'] });
    const legolas = field(game, 0, 'legolas', { bench: 0 }, { items: ['galadhrim-bow'] });
    game.fight();
    expect(game.state.phase).toBe('fight');
    expectRefused(game, 0, removeItems({ col: 3, row: 3 }), FIGHTING);
    expect(p.tongs).toBe(2);
    expect(checkAction(p, game.state, removeItems({ bench: 0 }))).toEqual({ ok: true });
    expect(game.act(0, removeItems({ bench: 0 }))).toEqual({ ok: true });
    expect(p.items).toEqual(['galadhrim-bow']);
    expect(p.bench[0]).toEqual({ id: legolas, unitId: 'legolas', star: 1, items: [] });
    expect(p.tongs).toBe(1);
    game.advance();
    expect(game.state.phase).toBe('planning');
    expect(game.act(0, removeItems({ col: 3, row: 3 }))).toEqual({ ok: true });
    expect(p.items).toEqual(['galadhrim-bow', 'anduril', 'blade']);
    expect(unitAt(game, 0, { col: 3, row: 3 })).toEqual({ id: gimli, unitId: 'gimli', star: 1, items: [] });
    expect(p.tongs).toBe(0);
  });

  it('can be used by a player the fights knock out until the fight phase ends, and are gone once they are out', () => {
    const game = planning(53, 1, 3);
    const out = playerOf(game, 2);
    out.hp = 1;
    const report = game.fight();
    expect(report.eliminated).toEqual([2]);
    field(game, 2, 'gimli', { bench: 0 }, { items: ['blade', 'ring-of-the-nine'] });
    expect(game.act(2, removeItems({ bench: 0 }))).toEqual({ ok: true });
    expect(out.items).toEqual(['blade', 'ring-of-the-nine']);
    expect(out.tongs).toBe(0);
    out.tongs = 3;
    game.advance();
    expect(out.placement).not.toBeNull();
    expect(out.tongs).toBe(0);
    expect(game.act(2, removeItems({ bench: 0 })).ok).toBe(false);
  });
});
