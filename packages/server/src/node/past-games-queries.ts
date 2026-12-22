import { howItEnded, pastSeats, type PastGame, type PastGames, type SeatFacts, type StoredSeat } from '../past-games.js';
import type { Sql } from './sql.js';

export const GAMES_AT_ONCE = 20;
export const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

interface GameRow {
  readonly id: string;
  readonly started_at: Date;
  readonly seconds: number;
  readonly people: number;
}

export async function queryPastGames(sql: Sql, player: string, after: string | null): Promise<PastGames> {
  if (after !== null && !UUID.test(after)) return { games: [], more: null };
  const rows = await sql.query<GameRow & SeatFacts & Pick<StoredSeat, 'board' | 'traits'>>(
    `select games.id, started_at, seconds, people, place, left_stage, left_round, disconnects, rejoins, board, traits
     from game_seats join games on games.id = game_seats.game_id
     where player_id = $1 and not practice
       and ($2::uuid is null or (started_at, games.id) < (select started_at, id from games where id = $2::uuid))
     order by started_at desc, games.id desc limit $3`,
    [player, after, GAMES_AT_ONCE + 1],
  );
  const games = rows.slice(0, GAMES_AT_ONCE);
  return {
    games: games.map((row) => ({ id: row.id, ...when(row), ...howItEnded(row), board: row.board, traits: row.traits })),
    more: rows.length > GAMES_AT_ONCE ? games.at(-1)!.id : null,
  };
}

export async function queryPastGame(sql: Sql, player: string, id: string): Promise<PastGame | null> {
  if (!UUID.test(id)) return null;
  const [game] = await sql.query<GameRow>(
    'select id, started_at, seconds, people from games where id = $1 and not practice and exists (select 1 from game_seats where game_id = games.id and player_id = $2)',
    [id, player],
  );
  if (game === undefined) return null;
  const seats = await sql.query<StoredSeat>(
    `select seat, person, player_id, player_deleted, players.name, place, left_stage, left_round, disconnects, rejoins, level, board, traits, gifts
     from game_seats left join players on players.id = player_id where game_id = $1`,
    [id],
  );
  return { ...when(game), seats: pastSeats(seats, player) };
}

function when({ started_at, seconds, people }: GameRow): Pick<PastGame, 'startedAt' | 'seconds' | 'botsOnly'> {
  return { startedAt: started_at.toISOString(), seconds, botsOnly: people === 1 };
}
