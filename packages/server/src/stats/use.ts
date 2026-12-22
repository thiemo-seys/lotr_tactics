import { GAME_KINDS, abandoned, playedToTheEnd, type GameEnd, type GameKind } from '../played-game.js';
import { PANELS, type PageCount, type Panel } from './page-counts.js';
import type { RoundPoint } from '../chronicle.js';

export interface UsedSeat {
  readonly person: true;
  readonly place: number | null;
  readonly left: RoundPoint | null;
  readonly readyRounds: number;
  readonly rounds: number;
}

export interface UsedGame {
  readonly day: string;
  readonly weekday: number;
  readonly hour: number;
  readonly kind: GameKind;
  readonly end: GameEnd;
  readonly people: number;
  readonly seconds: number;
  readonly seats: readonly UsedSeat[];
}

export interface UseStats {
  readonly games: number;
  readonly finished: number;
  readonly abandoned: number;
  readonly cutShort: number;
  readonly kinds: readonly { readonly kind: GameKind; readonly games: number }[];
  readonly days: readonly { readonly day: string; readonly games: number }[];
  readonly hours: readonly { readonly weekday: number; readonly hour: number; readonly games: number }[];
  readonly people: readonly { readonly people: number; readonly games: number }[];
  readonly lengths: readonly { readonly minutes: number; readonly games: number }[];
  readonly medianSeconds: number | null;
  readonly leavers: { readonly seats: number; readonly left: number; readonly rounds: readonly (RoundPoint & { readonly seats: number })[] };
  readonly readyPct: number | null;
  readonly visits: number;
  readonly visitsPlayed: number;
  readonly panels: readonly { readonly panel: Panel; readonly opened: number }[];
}

const LENGTH_MINUTES = 5;

export function useStats(games: readonly UsedGame[], counts: readonly PageCount<string>[]): UseStats {
  const seats = games.flatMap((game) => game.seats);
  const finished = games.filter((game) => game.seats.some(playedToTheEnd));
  const quit = games.filter((game) => abandoned(game.end, game.seats));
  const left = seats.filter((seat) => seat.left !== null);
  const total = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0);
  const counted = (name: string) => total(counts.filter((count) => count.name === name).map((count) => count.count));
  const rounds = total(seats.map((seat) => seat.rounds));
  return {
    games: games.length,
    finished: finished.length,
    abandoned: quit.length,
    cutShort: games.length - finished.length - quit.length,
    kinds: GAME_KINDS.map((kind) => ({ kind, games: games.filter((game) => game.kind === kind).length })),
    days: tally(games, (game) => game.day).map(([day, n]) => ({ day, games: n })),
    hours: tally(games, (game) => game.weekday * 24 + game.hour).map(([at, n]) => ({ weekday: Math.floor(at / 24), hour: at % 24, games: n })),
    people: tally(games, (game) => game.people).map(([people, n]) => ({ people, games: n })),
    lengths: tally(finished, (game) => Math.floor(game.seconds / 60 / LENGTH_MINUTES) * LENGTH_MINUTES).map(([minutes, n]) => ({ minutes, games: n })),
    medianSeconds: median(finished.map((game) => game.seconds)),
    leavers: {
      seats: seats.length,
      left: left.length,
      rounds: tally(left, (seat) => seat.left!.stage * 100 + seat.left!.round).map(([at, n]) => ({ stage: Math.floor(at / 100), round: at % 100, seats: n })),
    },
    readyPct: rounds === 0 ? null : (100 * total(seats.map((seat) => seat.readyRounds))) / rounds,
    visits: counted('visit'),
    visitsPlayed: counted('visit-played'),
    panels: PANELS.map((panel) => ({ panel, opened: counted(`panel:${panel}`) })).sort((a, b) => b.opened - a.opened),
  };
}

function tally<T, Key extends string | number>(rows: readonly T[], keyOf: (row: T) => Key): [Key, number][] {
  const counts = new Map<Key, number>();
  for (const row of rows) counts.set(keyOf(row), (counts.get(keyOf(row)) ?? 0) + 1);
  return [...counts].sort(([a], [b]) => (a < b ? -1 : 1));
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

