import type { LogEntry } from '../log.js';
import type { GameLabel } from '../played-game.js';
import { isGameVersion, type PageCount, type ServerCountName } from './page-counts.js';

export interface CountedError extends PageCount<ServerCountName> {
  readonly version: string;
}

export function countedError(entry: LogEntry, serverVersion: string): CountedError | null {
  if (entry.event !== 'error' && entry.event !== 'client-report') return null;
  const page = entry.event === 'client-report';
  const game = (entry.game ?? null) as GameLabel | null;
  if (game?.practice === true) return null;
  const report = entry.report as { readonly version?: unknown } | null | undefined;
  const version = page && typeof report?.version === 'string' && isGameVersion(report.version) ? report.version : serverVersion;
  return {
    version,
    kind: game?.kind ?? 'menu',
    name: page ? 'error:page' : 'error:server',
    count: 1,
  };
}
