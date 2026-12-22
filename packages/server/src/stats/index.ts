export * from './errors.js';
export * from './health.js';
export * from './page-counts.js';
export * from './play.js';
export * from './use.js';

export interface StatsFilter {
  readonly from: string | null;
  readonly to: string | null;
  readonly version: string | null;
  readonly kind: string | null;
}

export const MAX_STATS_GAMES = 5000;

export interface StatsAnswer<Stats> {
  readonly games: number;
  readonly versions: readonly string[];
  readonly stats: Stats;
}
