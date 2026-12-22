import { RATING } from './config.js';

export interface LeaderboardRow {
  readonly rank: number | null;
  readonly name: string;
  readonly picture: string;
  readonly you: boolean;
  readonly rating: number;
  readonly averagePlace: number;
  readonly wins: number;
  readonly games: number;
}

export interface Leaderboard {
  readonly rows: readonly LeaderboardRow[];
}

export const NOT_RATED = ['practice', 'bots', 'alone', 'stopped', 'called-off'] as const;
export type NotRated = (typeof NOT_RATED)[number];

export type GameRating =
  | { readonly rating: number; readonly change: number; readonly provisional: boolean }
  | { readonly notRated: NotRated };

export function shownRating(mu: number): number {
  return Math.max(0, Math.round(RATING.start + (mu - RATING.startMu) * RATING.perMu));
}
