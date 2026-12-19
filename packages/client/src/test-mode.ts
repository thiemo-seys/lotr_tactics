import type { PlayFlow, Show } from './flow.js';

export function linkTestMode(hash: URLSearchParams, saved: boolean, dev: boolean): boolean {
  if (!dev) return false;
  return hash.has('bots') || hash.has('first') ? hash.has('test') : saved;
}

export function nextSpeed(speed: number): number {
  return speed >= 4 ? 1 : speed * 2;
}

export function skipLabel(show: Show): string | null {
  if (show.kind === 'fight') return 'Skip fight';
  return show.kind === 'results' ? 'Skip results' : null;
}

export function skip(flow: PlayFlow, now: number): void {
  const { show } = flow;
  if (show.kind === 'fight') flow.showResults(show.round, now);
  else if (show.kind === 'results') flow.update(0, show.until);
}
