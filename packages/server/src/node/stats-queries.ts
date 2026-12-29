import type { ActiveTrait, BoardUnit, CouncilPick } from '../chronicle.js';
import type { UnitStageTotals } from '../fought.js';
import type { GameEnd, GameKind } from '../played-game.js';
import { MAX_STATS_GAMES, compareVersions, healthStats, playStats, useStats, type HealthRow, type PlayStats, type StageNumbers, type StatsFilter, type UseStats } from '../stats/index.js';
import type { PageKind } from '../stats/page-counts.js';
import type { GiftId } from '@lotr-tactics/sim';
import type { Sql, SqlValue } from './sql.js';

export interface StatsQuery extends StatsFilter {
  readonly zone: string;
}

function chosen(filter: StatsQuery, exceptFirst: boolean): { readonly games: string; readonly matching: string; readonly values: SqlValue[] } {
  const values: SqlValue[] = [filter.zone];
  const where = ['not practice'];
  const day = `(started_at at time zone $1)::date`;
  const add = (condition: (at: string) => string, value: string | null) => {
    if (value === null) return;
    values.push(value);
    where.push(condition(`$${values.length}`));
  };
  add((at) => `${day} >= ${at}::date`, filter.from);
  add((at) => `${day} <= ${at}::date`, filter.to);
  add((at) => `version = ${at}`, filter.version);
  add((at) => `kind = ${at}`, filter.kind);
  if (exceptFirst && filter.kind === null) where.push(`kind <> 'first'`);
  const matching = `games where ${where.join(' and ')}`;
  return { games: `(select * from ${matching} order by started_at desc limit ${MAX_STATS_GAMES}) games`, matching, values };
}

function countsWhere(filter: StatsQuery): { readonly where: string; readonly values: SqlValue[] } {
  const values: SqlValue[] = [];
  const where = ['true'];
  const add = (condition: (at: string) => string, value: string | null) => {
    if (value === null) return;
    values.push(value);
    where.push(condition(`$${values.length}`));
  };
  add((at) => `day >= ${at}::date`, filter.from);
  add((at) => `day <= ${at}::date`, filter.to);
  add((at) => `version = ${at}`, filter.version);
  add((at) => `kind = ${at}`, filter.kind);
  return { where: where.join(' and '), values };
}

interface SeatRow {
  readonly place: number;
  readonly board: BoardUnit[];
  readonly traits: ActiveTrait[];
  readonly gifts: GiftId[];
  readonly picks: CouncilPick[];
  readonly stages: StageNumbers[];
  readonly units: UnitStageTotals[];
}

export async function queryPlay(sql: Sql, filter: StatsQuery): Promise<PlayStats> {
  const { games, values } = chosen(filter, true);
  const seats = await sql.query<SeatRow>(
    `select place::int, board, traits, gifts, picks, stages, unit_totals as units, $1::text as zone from ${games}
     join game_seats on game_id = games.id where person and place is not null and left_stage is null`,
    values,
  );
  return playStats(seats);
}

export async function queryUse(sql: Sql, filter: StatsQuery): Promise<UseStats> {
  const { games, values } = chosen(filter, false);
  const rows = await sql.query<{
    id: string; day: string; weekday: number; hour: number; kind: GameKind; ended: GameEnd; people: number; seconds: number;
    place: number | null; left_stage: number | null; left_round: number | null; ready_rounds: number; rounds_played: number;
  }>(
    `select games.id, to_char(started_at at time zone $1, 'YYYY-MM-DD') as day, extract(isodow from started_at at time zone $1)::int - 1 as weekday,
       extract(hour from started_at at time zone $1)::int as hour, kind, ended, people::int, seconds,
       place::int, left_stage::int, left_round::int, ready_rounds::int, rounds_played::int
     from ${games} join game_seats on game_id = games.id where person order by started_at, games.id, seat`,
    values,
  );
  const byGame = new Map<string, typeof rows>();
  for (const row of rows) byGame.set(row.id, [...(byGame.get(row.id) ?? []), row]);
  const played = [...byGame.values()].map((seats) => {
    const { day, weekday, hour, kind, ended, people, seconds } = seats[0]!;
    return {
      day, weekday, hour, kind, end: ended, people, seconds,
      seats: seats.map((seat) => ({
        person: true as const,
        place: seat.place,
        left: seat.left_stage === null || seat.left_round === null ? null : { stage: seat.left_stage, round: seat.left_round },
        readyRounds: seat.ready_rounds,
        rounds: seat.rounds_played,
      })),
    };
  });
  const counted = countsWhere(filter);
  const counts = await sql.query<{ kind: PageKind; name: string; count: number }>(
    `select kind, name, sum(count)::float8 as count from page_counts where ${counted.where} group by kind, name`,
    counted.values,
  );
  return useStats(played, counts);
}

export async function queryHealth(sql: Sql, filter: StatsQuery): Promise<HealthRow[]> {
  const { games, values } = chosen(filter, false);
  const played = await sql.query<{ version: string; end: GameEnd; disconnects: number; rejoins: number }>(
    `select version, ended as "end", sum(disconnects)::int as disconnects, sum(rejoins)::int as rejoins, $1::text as zone
     from ${games} join game_seats on game_id = games.id where person group by games.id, version, ended`,
    values,
  );
  const counted = countsWhere(filter);
  const counts = await sql.query<{ version: string; kind: PageKind; name: string; count: number }>(
    `select version, kind, name, sum(count)::float8 as count from page_counts where ${counted.where} group by version, kind, name`,
    counted.values,
  );
  return healthStats(played, counts);
}

export async function countGames(sql: Sql, filter: StatsQuery, exceptFirst: boolean): Promise<number> {
  const { matching, values } = chosen(filter, exceptFirst);
  const [row] = await sql.query<{ games: number }>(`select count(*)::int as games, $1::text as zone from ${matching}`, values);
  return row!.games;
}

export async function queryVersions(sql: Sql): Promise<string[]> {
  const rows = await sql.query<{ version: string }>('select version from games union select version from page_counts');
  return rows.map((row) => row.version).sort((a, b) => compareVersions(b, a));
}
