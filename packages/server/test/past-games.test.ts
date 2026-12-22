import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SILENT } from '../src/log.js';
import { GAMES_AT_ONCE, queryPastGame, queryPastGames } from '../src/node/past-games-queries.js';
import { Storage } from '../src/node/storage.js';
import { pastSeats, type StoredSeat } from '../src/past-games.js';
import { leftEarly, type PlayedGame } from '../src/played-game.js';
import { testDatabase, type TestDatabase } from './database.js';
import { testMatch, timeOut, type TestMatch } from './helpers.js';

const FRODO = '00000000-0000-4000-8000-00000000000f';
const SAM = '00000000-0000-4000-8000-00000000000a';
const NOW = new Date('2026-12-24T20:00:00Z');

let database: TestDatabase;
let storage: Storage;
let clock = NOW;
let ids = 0;

function playOut(t: TestMatch): TestMatch {
  while (!t.match.isOver()) {
    if (t.match.isFinishing()) t.match.update();
    else timeOut(t);
  }
  return t;
}

const played = (t: TestMatch, more: Partial<PlayedGame> = {}): PlayedGame => ({
  id: `00000000-0000-4000-9000-${String(++ids).padStart(12, '0')}`,
  version: '1.0.0', build: 'b', kind: 'friends', practice: false, end: 'finished', people: 2, seconds: 1800,
  summary: t.match.summary(), record: t.match.record(), owners: [{ account: FRODO }, { account: SAM }],
  ...more,
});

async function save(...games: PlayedGame[]): Promise<void> {
  for (const game of games) storage.save(game);
  await storage.settled();
}

const FINISHED = playOut(testMatch(7, [0, 1]));

beforeAll(async () => {
  database = await testDatabase();
  storage = new Storage({ database, version: '1.0.0', log: SILENT, now: () => clock });
  await storage.settled();
  await database.query("insert into players (id, name, name_key, picture) values ($1, 'Frodo', 'frodo', 'frodo'), ($2, 'Sam', 'sam', 'sam')", [FRODO, SAM]);
});
afterAll(() => storage.close());

describe('a past game (accounts-spec section 8)', () => {
  it('has every seat as the game ended, in order of place, under the name each account has now', async () => {
    const game = played(FINISHED);
    await save(game);
    await database.query("update players set name = 'Samwise' where id = $1", [SAM]);
    const past = (await queryPastGame(database, FRODO, game.id))!;
    expect(past).toMatchObject({ startedAt: new Date(NOW.getTime() - 1800 * 1000).toISOString(), seconds: 1800, botsOnly: false });
    expect(past.seats.map((seat) => seat.place)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    for (const seat of past.seats) {
      const { level, board, traits, gifts, place } = game.summary.seats[seat.seat]!;
      expect(seat).toMatchObject({ level, board, traits, gifts, place });
    }
    const bySeat = [...past.seats].sort((a, b) => a.seat - b.seat);
    expect(bySeat.map((seat) => seat.name)).toEqual(['Frodo', 'Samwise', 'Bot 1', 'Bot 2', 'Bot 3', 'Bot 4', 'Bot 5', 'Bot 6']);
    expect(bySeat.map((seat) => seat.you)).toEqual([true, ...Array.from({ length: 7 }, () => false)]);
  });

  it('is only for people who played it, and never a practice game', async () => {
    const [bots, practice] = [played(FINISHED, { owners: [{ account: SAM }] }), played(FINISHED, { practice: true })];
    await save(bots, practice);
    expect(await queryPastGame(database, SAM, bots.id)).not.toBeNull();
    expect(await queryPastGame(database, FRODO, bots.id)).toBeNull();
    expect(await queryPastGame(database, FRODO, practice.id)).toBeNull();
    expect(await queryPastGame(database, FRODO, "'; drop table games")).toBeNull();
  });

  it('names guests and deleted players for what they are', () => {
    const seat = (more: Partial<StoredSeat>): StoredSeat => ({
      seat: 0, person: true, player_id: null, player_deleted: false, name: null, level: 5, board: [], traits: [], gifts: [],
      place: null, left_stage: null, left_round: null, disconnects: 0, rejoins: 0, ...more,
    });
    const seats = pastSeats([
      seat({ seat: 0, place: 8 }),
      seat({ seat: 1, place: 7, player_deleted: true }),
      seat({ seat: 2, person: false }),
      seat({ seat: 3, place: 3, left_stage: 2, left_round: 1 }),
      seat({ seat: 4, left_stage: 4, left_round: 2, name: 'Sam', player_id: SAM }),
    ], SAM);
    expect(seats.map(({ name, kind, place, left }) => [name, kind, place, left?.stage ?? null])).toEqual([
      ['Bot 1', 'bot', null, null],
      ['Deleted player', 'deleted', 7, null],
      ['Guest', 'guest', 8, null],
      ['Sam', 'account', null, 4],
      ['Guest', 'guest', null, 2],
    ]);
  });
});

describe('leaving early (accounts-spec section 8)', () => {
  it('is pressing Leave while still in, not losing the connection, unless the game ended without a place', () => {
    const t = testMatch(7, [0, 1, 2]);
    t.match.setConnected(0, false);
    t.match.setConnected(0, true);
    t.match.leave(0);
    t.match.setConnected(1, false);
    const early = () => t.match.summary().seats.slice(0, 3).map(leftEarly);
    expect(early()).toEqual([true, true, false]);
    playOut(t);
    expect(early()).toEqual([true, false, false]);
    expect(t.match.summary().seats[1]!.place).not.toBeNull();
  });
});

describe('the list of past games (accounts-spec section 8)', () => {
  it('has the newest first, a page at a time, with nothing twice or left out', async () => {
    await database.query('delete from games');
    const total = GAMES_AT_ONCE + 3;
    const games = Array.from({ length: total }, () => played(FINISHED));
    for (const [i, game] of games.entries()) {
      clock = new Date(NOW.getTime() + Math.floor(i / 2) * 60_000);
      await save(game);
    }
    const first = await queryPastGames(database, FRODO, null);
    expect(first.games).toHaveLength(GAMES_AT_ONCE);
    const second = await queryPastGames(database, FRODO, first.more);
    expect(second.more).toBeNull();
    expect([...first.games, ...second.games].map((game) => game.id)).toEqual(games.map((game) => game.id).reverse());
  });

  it("says the player's own place and board, that a game was against bots only, and nothing of practice games", async () => {
    await database.query('delete from games');
    const alone = testMatch(9, [0]);
    alone.match.leave(0);
    await save(played(FINISHED, { practice: true }), played(alone, { kind: 'bots', people: 1, end: 'empty', owners: [{ account: FRODO }] }));
    clock = new Date(clock.getTime() + 1000);
    await save(played(FINISHED));
    const { games } = await queryPastGames(database, FRODO, null);
    const mine = FINISHED.match.summary().seats[0]!;
    expect(games).toMatchObject([
      { botsOnly: false, place: mine.place, left: null, board: mine.board, traits: mine.traits },
      { botsOnly: true, place: null, left: { stage: 1, round: 1 } },
    ]);
    expect((await queryPastGames(database, SAM, null)).games).toHaveLength(1);
    expect(await queryPastGames(database, FRODO, 'nonsense')).toEqual({ games: [], more: null });
  });
});
