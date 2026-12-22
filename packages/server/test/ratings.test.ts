import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { SeatOwner } from '../src/account.js';
import type { SeatSummary } from '../src/chronicle.js';
import { shownRating } from '../src/leaderboard.js';
import { SILENT } from '../src/log.js';
import { Accounts } from '../src/node/accounts.js';
import { notRated, type RatedSeat } from '../src/node/rating-book.js';
import { rateEveryGame } from '../src/node/ratings.js';
import { NEW_PLAYER, rate } from '../src/node/skill.js';
import { Storage } from '../src/node/storage.js';
import type { PlayedGame } from '../src/played-game.js';
import { testDatabase, type TestDatabase } from './database.js';
import { testMatch } from './helpers.js';

const [FRODO, SAM, PIPPIN] = ['f', 'a', 'b'].map((end) => ({ id: `00000000-0000-4000-8000-00000000000${end}`, name: '', picture: 'frodo' })) as [Who, Who, Who];
interface Who { readonly id: string; readonly name: string; readonly picture: string }
type Sitting = Who | 'guest' | 'bot';
type Ending = number | 'left' | 'dropped' | 'in';

const NOW = new Date('2026-12-24T20:00:00Z');
const { summary, record } = (({ match }) => ({ summary: match.summary(), record: match.record() }))(testMatch(7, [0]));
let database: TestDatabase;
let storage: Storage;
let accounts: Accounts;
let ids = 0;

function ending(end: Ending): Pick<SeatSummary, 'place' | 'left' | 'disconnects' | 'rejoins'> {
  const at = { stage: 4, round: 2 };
  if (end === 'left') return { place: 4, left: at, disconnects: 0, rejoins: 0 };
  if (end === 'dropped') return { place: 4, left: at, disconnects: 1, rejoins: 0 };
  return { place: end === 'in' ? null : end, left: null, disconnects: 0, rejoins: 0 };
}

function played(table: readonly (readonly [Sitting, Ending])[], more: Partial<PlayedGame> = {}): PlayedGame {
  const id = `00000000-0000-4000-9000-${String(++ids).padStart(12, '0')}`;
  const owners = table.map(([who], seat): SeatOwner => (who === 'bot' ? null : who === 'guest' ? { token: `${id} ${seat}` } : { account: who.id }));
  return {
    id, version: '1.0.0', build: 'b', kind: 'friends', practice: false, end: 'finished', people: table.filter(([who]) => who !== 'bot').length, seconds: 1800,
    summary: { ...summary, seats: table.map(([who, end], seat) => ({ ...summary.seats[seat]!, person: who !== 'bot', ...ending(end) })) },
    record, owners, ...more,
  };
}

const bots = (...places: Ending[]): [Sitting, Ending][] => places.map((place) => ['bot', place]);
const FOUR_GAMES = () => [
  played([[FRODO, 1], [SAM, 5], [PIPPIN, 3], ...bots(2, 4, 6, 7, 8)]),
  played([[FRODO, 2], [SAM, 1], ['guest', 4], ...bots(3, 5, 6, 7, 8)]),
  played([[FRODO, 'left'], [SAM, 1], [PIPPIN, 'left'], ...bots(2, 3, 4, 6, 7)]),
  played([[FRODO, 3], [PIPPIN, 2], ...bots(1, 4, 5, 6, 7, 8)]),
];

async function save(...games: PlayedGame[]): Promise<void> {
  for (const game of games) storage.save(game);
  await storage.settled();
}

const board = async (who: Who | null = null) => (await accounts.leaderboard(who)).rows;
const everything = async () => ({
  players: await database.query('select * from player_ratings order by player_id'),
  book: await database.query('select * from rating_book'),
  seats: await database.query('select game_id, seat, entered_mu, entered_sigma, rated_mu from game_seats order by game_id, seat'),
});

beforeAll(async () => {
  database = await testDatabase();
  storage = new Storage({ database, version: '1.0.0', log: SILENT, now: () => NOW });
  accounts = new Accounts(storage, () => NOW);
  await storage.settled();
});
afterAll(() => storage.close());
beforeEach(async () => {
  for (const table of ['games', 'players', 'rating_book']) await database.query(`delete from ${table}`);
  await database.query("insert into players (id, name, name_key, picture) values ($1, 'Frodo', 'frodo', 'frodo'), ($2, 'Sam', 'sam', 'sam'), ($3, 'Pippin', 'pippin', 'pippin')", [FRODO.id, SAM.id, PIPPIN.id]);
});

describe('the rating method (ratings-spec section 2)', () => {
  it("gives the values in OpenSkill's own documentation for four new players, and for a tie", () => {
    const four = [NEW_PLAYER, NEW_PLAYER, NEW_PLAYER, NEW_PLAYER];
    const shown = (ranks: number[]) => rate(four, ranks).map(({ mu, sigma }) => [Number(mu.toFixed(2)), Number(sigma.toFixed(2))]);
    expect(shown([4, 1, 3, 2])).toEqual([[20.96, 8.08], [27.8, 8.26], [24.69, 8.08], [26.55, 8.18]]);
    const [first, second, third, fourth] = rate(four, [1, 9, 2, 9]);
    expect(second).toEqual(fourth);
    expect(first!.mu).toBeGreaterThan(third!.mu);
    expect(third!.mu).toBeGreaterThan(second!.mu);
  });

  it('starts a new player on 1500', () => {
    expect(shownRating(NEW_PLAYER.mu)).toBe(1500);
    expect(shownRating(-100)).toBe(0);
  });
});

describe('the leaderboard (ratings-spec section 4)', () => {
  it('has the ratings, places, wins and games of four games worked out separately', async () => {
    await save(...FOUR_GAMES());
    expect((await board(SAM)).map(({ rank, name, you, rating, averagePlace, wins, games }) => [rank, name, you, rating, averagePlace, wins, games])).toEqual([
      [null, 'Sam', true, 1693, (5 + 1 + 1) / 3, 2, 3],
      [null, 'Frodo', false, 1571, (1 + 2 + 8 + 3) / 4, 1, 4],
      [null, 'Pippin', false, 1504, (3 + 8 + 2) / 3, 0, 3],
    ]);
  });

  it('ranks a player from their fifth game on, above everyone provisional', async () => {
    await save(...Array.from({ length: 4 }, () => played([[FRODO, 8], [SAM, 7], ...bots(1, 2, 3, 4, 5, 6)])));
    expect((await board()).map(({ rank }) => rank)).toEqual([null, null]);
    await save(played([[FRODO, 8], [PIPPIN, 1], ...bots(2, 3, 4, 5, 6, 7)]));
    expect((await board()).map(({ rank, name }) => [rank, name])).toEqual([[1, 'Frodo'], [null, 'Pippin'], [null, 'Sam']]);
  });
});

describe('which games count (ratings-spec section 3)', () => {
  it.each([
    ['against bots only', 'bots', () => played([[FRODO, 1], ...bots(2, 3, 4, 5, 6, 7, 8)], { kind: 'bots' })],
    ['with one person signed in', 'alone', () => played([[FRODO, 1], ['guest', 2], ...bots(3, 4, 5, 6, 7, 8)])],
    ['of practice', 'practice', () => played([[FRODO, 1], [SAM, 2], ...bots(3, 4, 5, 6, 7, 8)], { practice: true })],
    ['the server ended by stopping', 'stopped', () => played([[FRODO, 'in'], [SAM, 8], ...bots('in', 'in', 'in', 'in', 'in', 'in')], { end: 'stopped' })],
    ['an error ended', 'stopped', () => played([[FRODO, 'in'], [SAM, 8], ...bots('in', 'in', 'in', 'in', 'in', 'in')], { end: 'error' })],
    ['called off', 'called-off', () => played([[FRODO, 'left'], [SAM, 'left'], ...bots('in', 'in', 'in', 'in', 'in', 8)], { end: 'empty' })],
  ] as const)('changes nothing for a game %s, and says why', async (_, reason, game) => {
    await save(...FOUR_GAMES());
    const before = await everything();
    const extra = game();
    await save(extra);
    const after = await everything();
    expect({ ...after, seats: after.seats.length - 8 }).toEqual({ ...before, seats: before.seats.length });
    await database.transaction(rateEveryGame);
    expect((await everything()).players).toEqual(before.players);
    expect(await accounts.gameRating(FRODO, extra.id)).toEqual({ notRated: reason });
  });

  it('counts a game that stopped once someone was out, with the bots still in above them', async () => {
    const stopped = played([[FRODO, 8], [SAM, 'left'], ...bots('in', 'in', 'in', 'in', 'in', 7)], { end: 'empty' });
    await save(stopped);
    const ended = await board();
    await database.query('delete from games');
    await database.query('delete from player_ratings');
    await database.query('delete from rating_book');
    await save(played([[FRODO, 8], [SAM, 'left'], ...bots(1, 2, 3, 4, 5, 7)]));
    expect(ended).toEqual(await board());
    expect(ended.map((row) => row.name)).toEqual(['Frodo', 'Sam']);
    expect(ended[0]!.rating).toBeLessThan(1500);
  });

  it("counts leaving early as last, level with others who did, and losing the connection as the bot's place", async () => {
    const frodoIn = async (end: Ending) => {
      await database.query('delete from games');
      await database.query('delete from player_ratings');
      await database.query('delete from rating_book');
      await save(played([[FRODO, end], [SAM, 1], ['guest', 8], ...bots(2, 3, 5, 6, 7)]));
      return (await board()).find((row) => row.name === 'Frodo')!;
    };
    const [left, dropped, fourth] = [await frodoIn('left'), await frodoIn('dropped'), await frodoIn(4)];
    expect(dropped).toEqual(fourth);
    expect(left.averagePlace).toBe(8);
    expect(left.rating).toBeLessThan(fourth.rating);
    await save(played([[SAM, 'left'], [PIPPIN, 'left'], ['guest', 1], ...bots(2, 3, 5, 6, 7)]));
    expect((await board()).find((row) => row.name === 'Pippin')!.averagePlace).toBe(8);
  });

  it('gives the reason in the order a player can do something about it', () => {
    const seat = (n: number, account: string | null): RatedSeat => ({ seat: n, person: true, account, deleted: false, place: n, leftEarly: false, entered: null });
    expect(notRated({ practice: false, ended: 'finished', seats: [seat(1, 'a'), seat(2, null)] })).toBe('alone');
    expect(notRated({ practice: false, ended: 'finished', seats: [seat(1, 'a'), { ...seat(2, null), deleted: true }] })).toBeNull();
  });
});

describe('calculating again (ratings-spec section 5)', () => {
  it('gives exactly what adding each game as it ended gave', async () => {
    await save(...Array.from({ length: 12 }, FOUR_GAMES).flat());
    const before = await everything();
    expect(before.players).toHaveLength(3);
    await database.query('update game_seats set entered_mu = null, entered_sigma = null, rated_mu = null');
    await database.query('update player_ratings set mu = 0');
    await database.query('delete from rating_book');
    await database.transaction(rateEveryGame);
    expect(await everything()).toEqual(before);
  });

  it('happens as the server starts with another formula', async () => {
    await save(...FOUR_GAMES());
    const before = await everything();
    await database.query('update rating_book set formula = 0, bot_mu = 99');
    await database.query('update player_ratings set mu = 0');
    const next = new Storage({ database, version: '1.0.0', log: SILENT, now: () => NOW });
    await next.settled();
    expect(await everything()).toEqual(before);
    await next.close();
  });

  it('counts a claimed game where it was played, for everyone after it', async () => {
    const [first, ...rest] = FOUR_GAMES();
    await save(first!, ...rest);
    const whole = await everything();
    const asGuest = { ...first!, owners: first!.owners.map((owner, seat) => (seat === 1 ? { token: 'sam-seat' } : owner)) };
    await database.query('delete from games');
    await database.query('delete from player_ratings');
    await database.query('delete from rating_book');
    await save(asGuest, ...rest);
    expect((await everything()).players).not.toEqual(whole.players);
    expect(await accounts.claim(SAM, 'sam-seat')).toBe(true);
    expect(await everything()).toEqual(whole);
  });

  it('leaves out a deleted account and keeps what others got from playing it', async () => {
    await save(...FOUR_GAMES());
    const others = (await everything()).players.filter((row) => (row as { player_id: string }).player_id !== SAM.id);
    await accounts.delete(SAM);
    expect((await board()).map((row) => row.name)).toEqual(['Frodo', 'Pippin']);
    expect((await everything()).players).toEqual(others);
    await database.transaction(rateEveryGame);
    expect((await everything()).players).toEqual(others);
  });
});

describe("a game's rating (ratings-spec section 6)", () => {
  it("is the player's new rating and how much it changed", async () => {
    const [first, second] = FOUR_GAMES();
    await save(first!, second!);
    const [one, two] = [await accounts.gameRating(SAM, first!.id), await accounts.gameRating(SAM, second!.id)] as { rating: number; change: number }[];
    expect(one).toMatchObject({ change: one!.rating - 1500, provisional: true });
    expect(two!.change).toBe(two!.rating - one!.rating);
    expect(two!.rating).toBe((await board()).find((row) => row.name === 'Sam')!.rating);
    expect(await accounts.gameRating(PIPPIN, second!.id)).toBeNull();
    expect(await accounts.gameRating(SAM, 'nope')).toBeNull();
  });
});
