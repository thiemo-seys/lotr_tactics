import type { GameEnd } from '../played-game.js';
import { FPS_STEPS, LOAD_SECONDS, bucketNames, type PageCount } from './page-counts.js';

export interface VersionedGame {
  readonly version: string;
  readonly end: GameEnd;
  readonly disconnects: number;
  readonly rejoins: number;
}

export interface VersionedCount extends PageCount<string> {
  readonly version: string;
}

export interface HealthRow {
  readonly version: string;
  readonly games: number;
  readonly brokenGames: number;
  readonly serverErrors: number;
  readonly pageErrors: number;
  readonly disconnects: number;
  readonly rejoins: number;
  readonly mismatches: number;
  readonly loads: readonly number[];
  readonly fps: readonly number[];
}

export function healthStats(games: readonly VersionedGame[], counts: readonly VersionedCount[]): HealthRow[] {
  const versions = [...new Set([...games, ...counts].map((row) => row.version))].sort((a, b) => compareVersions(b, a));
  return versions.map((version) => {
    const played = games.filter((game) => game.version === version);
    const counted = (name: string) => counts.filter((count) => count.version === version && count.name === name).reduce((sum, { count }) => sum + count, 0);
    return {
      version,
      games: played.length,
      brokenGames: played.filter((game) => game.end === 'error').length,
      serverErrors: counted('error:server'),
      pageErrors: counted('error:page'),
      disconnects: played.reduce((sum, game) => sum + game.disconnects, 0),
      rejoins: played.reduce((sum, game) => sum + game.rejoins, 0),
      mismatches: counted('fight-mismatch'),
      loads: bucketNames('load', LOAD_SECONDS).map(counted),
      fps: bucketNames('fps', FPS_STEPS).map(counted),
    };
  });
}

export function compareVersions(a: string, b: string): number {
  const [x, y] = [a, b].map((version) => version.split('.').map(Number)) as [number[], number[]];
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const difference = (x[i] ?? 0) - (y[i] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}
