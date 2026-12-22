import { RATING } from '../config.js';
import { shownRating, type GameRating, type Leaderboard, type LeaderboardRow } from '../leaderboard.js';
import type { GameEnd } from '../played-game.js';
import { howItEnded, type SeatFacts } from '../past-games.js';
import { RATING_FORMULA, RatingBook, notRated, type PlayerRating, type RatedGame, type SeatRating } from './rating-book.js';
import type { Skill } from './skill.js';
import type { Sql, SqlValue } from './sql.js';

const LOCK = 7_103_292;
const GAMES_AT_ONCE = 200;
const LISTED = 100;
const WITH_TWO_ACCOUNTS = '(select count(*) from game_seats where game_id = games.id and (player_id is not null or player_deleted)) >= 2';

interface SeatRow extends SeatFacts {
  readonly id: string;
  readonly number: string;
  readonly practice: boolean;
  readonly ended: GameEnd;
  readonly seat: number;
  readonly person: boolean;
  readonly player_id: string | null;
  readonly player_deleted: boolean;
  readonly entered_mu: number | null;
  readonly entered_sigma: number | null;
}

interface StoredGame extends RatedGame {
  readonly id: string;
  readonly number: string;
}

interface BookRow {
  readonly formula: number;
  readonly bot_mu: number;
  readonly bot_sigma: number;
}

type PlayerRow = PlayerRating & { readonly player_id: string };

export async function lockRatings(sql: Sql): Promise<void> {
  await sql.query('select pg_advisory_xact_lock($1)', [LOCK]);
}

export async function rateNewGame(sql: Sql, id: string): Promise<void> {
  const [game] = await storedGames(sql, 'id = $1', [id]);
  if (game === undefined || notRated(game) !== null) return;
  const accounts = game.seats.flatMap(({ account }) => (account === null ? [] : [account]));
  const [stored] = await sql.query<BookRow>('select formula, bot_mu, bot_sigma from rating_book');
  const known = await sql.query<PlayerRow>('select player_id, mu, sigma, games, places, wins from player_ratings where player_id = any(string_to_array($1, \',\')::uuid[])', [accounts.join(',')]);
  const book = new RatingBook(stored === undefined ? undefined : { mu: stored.bot_mu, sigma: stored.bot_sigma }, known.map(({ player_id, ...rating }) => [player_id, rating]));
  await writeSeats(sql, [{ id, seats: book.add(game) }]);
  await writeBook(sql, book);
}

export async function rateEveryGame(sql: Sql): Promise<void> {
  const book = new RatingBook();
  for (let after = '0'; ; ) {
    const games = await storedGames(sql, `number > $1 and ${WITH_TWO_ACCOUNTS} order by number limit $2`, [after, GAMES_AT_ONCE]);
    await writeSeats(sql, games.map((game) => ({ id: game.id, seats: book.add(game) })));
    if (games.length < GAMES_AT_ONCE) break;
    after = games.at(-1)!.number;
  }
  await sql.query('delete from player_ratings');
  await writeBook(sql, book);
}

export async function rateAgainIfChanged(sql: Sql): Promise<void> {
  await lockRatings(sql);
  const [book] = await sql.query<BookRow>('select formula from rating_book');
  if (book?.formula !== RATING_FORMULA) await rateEveryGame(sql);
}

export async function queryLeaderboard(sql: Sql, me: string | null): Promise<Leaderboard> {
  const rows = await sql.query<Omit<PlayerRow, 'player_id' | 'sigma'> & { readonly name: string; readonly picture: string; readonly you: boolean; readonly rank: number | null }>(
    `select name, picture, mu, games, places, wins, you, case when provisional then null else place end as rank
     from (
       select name, picture, mu, games, places, wins, provisional, players.id is not distinct from $1::uuid as you,
         rank() over (partition by provisional order by mu desc)::int as place
       from (select *, games < $2 as provisional from player_ratings) as rated join players on players.id = player_id
     ) as ranked
     where place <= $3 or you order by provisional, mu desc, name`,
    [me, RATING.provisionalGames, LISTED],
  );
  return {
    rows: rows.map(({ rank, name, picture, you, mu, games, places, wins }): LeaderboardRow => ({ rank, name, picture, you, rating: shownRating(mu), averagePlace: places / games, wins, games })),
  };
}

export async function queryGameRating(sql: Sql, player: string, id: string): Promise<GameRating | null> {
  const [game] = await storedGames(sql, 'id = $1 and exists (select 1 from game_seats where game_id = games.id and player_id = $2)', [id, player]);
  if (game === undefined) return null;
  const reason = notRated(game);
  if (reason !== null) return { notRated: reason };
  const [rated] = await sql.query<{ entered_mu: number; rated_mu: number; games: number }>(
    'select entered_mu, rated_mu, games from game_seats join player_ratings using (player_id) where game_id = $1 and player_id = $2 and rated_mu is not null',
    [id, player],
  );
  if (rated === undefined) return null;
  const rating = shownRating(rated.rated_mu);
  return { rating, change: rating - shownRating(rated.entered_mu), provisional: rated.games < RATING.provisionalGames };
}

async function storedGames(sql: Sql, which: string, values: readonly SqlValue[]): Promise<StoredGame[]> {
  const rows = await sql.query<SeatRow>(
    `select id, number::text as number, practice, ended, seat, person, player_id, player_deleted,
       place, left_stage, left_round, disconnects, rejoins, entered_mu, entered_sigma
     from (select id, number, practice, ended from games where ${which}) as chosen join game_seats on game_id = id
     order by chosen.number, seat`,
    values,
  );
  const games = new Map<string, StoredGame & { readonly seats: RatedGame['seats'][number][] }>();
  for (const row of rows) {
    const { id, number, practice, ended } = row;
    if (!games.has(id)) games.set(id, { id, number, practice, ended, seats: [] });
    games.get(id)!.seats.push({
      seat: row.seat,
      person: row.person,
      account: row.player_id,
      deleted: row.player_deleted,
      place: row.place,
      leftEarly: howItEnded(row).left !== null,
      entered: enteredWith(row),
    });
  }
  return [...games.values()];
}

function enteredWith({ entered_mu: mu, entered_sigma: sigma }: SeatRow): Skill | null {
  return mu === null || sigma === null ? null : { mu, sigma };
}

async function writeSeats(sql: Sql, games: readonly { readonly id: string; readonly seats: readonly SeatRating[] }[]): Promise<void> {
  const rows = games.flatMap(({ id, seats }) =>
    seats.map(({ seat, entered, after }) => ({ game_id: id, seat, entered_mu: entered.mu, entered_sigma: entered.sigma, rated_mu: after.mu })),
  );
  if (rows.length === 0) return;
  await sql.query(
    `update game_seats set entered_mu = new.entered_mu, entered_sigma = new.entered_sigma, rated_mu = new.rated_mu
     from jsonb_to_recordset($1::jsonb) as new (game_id uuid, seat smallint, entered_mu float8, entered_sigma float8, rated_mu float8)
     where game_seats.game_id = new.game_id and game_seats.seat = new.seat
       and (game_seats.entered_mu, game_seats.entered_sigma, game_seats.rated_mu) is distinct from (new.entered_mu, new.entered_sigma, new.rated_mu)`,
    [JSON.stringify(rows)],
  );
}

async function writeBook(sql: Sql, { bots, players }: RatingBook): Promise<void> {
  await sql.query(
    `insert into rating_book (formula, bot_mu, bot_sigma) values ($1, $2, $3)
     on conflict (single) do update set formula = excluded.formula, bot_mu = excluded.bot_mu, bot_sigma = excluded.bot_sigma`,
    [RATING_FORMULA, bots.mu, bots.sigma],
  );
  if (players.size === 0) return;
  await sql.query(
    `insert into player_ratings (player_id, mu, sigma, games, places, wins)
     select player_id, mu, sigma, games, places, wins
     from jsonb_to_recordset($1::jsonb) as new (player_id uuid, mu float8, sigma float8, games integer, places integer, wins integer)
     on conflict (player_id) do update set mu = excluded.mu, sigma = excluded.sigma, games = excluded.games, places = excluded.places, wins = excluded.wins`,
    [JSON.stringify([...players].map(([player_id, rating]) => ({ player_id, ...rating })))],
  );
}
