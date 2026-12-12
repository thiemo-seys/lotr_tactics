// Test mode on the play page (docs/game-spec.md section 12, Test mode): for agents and developers
// testing a game against bots, the fight's speed and a Skip button in the top bar, in a dev build
// only. Players never see it: the play page plays every fight at 1× to its end.

import type { PlayFlow, Show } from './flow.js';

/**
 * Whether the page is in test mode: only in a dev build, asked for with `&test` in a `#bots` link.
 * A page that rejoins its game, opened without a `#bots` link, keeps what its tab had (`saved`).
 */
export function linkTestMode(hash: URLSearchParams, saved: boolean, dev: boolean): boolean {
  if (!dev) return false;
  return hash.has('bots') ? hash.has('test') : saved;
}

/** The speed after `speed` on the speed button: 1×, 2×, 4×, then 1× again. */
export function nextSpeed(speed: number): number {
  return speed >= 4 ? 1 : speed * 2;
}

/** What Skip says for what is on screen, or null when there is nothing to skip. */
export function skipLabel(show: Show): string | null {
  if (show.kind === 'fight') return 'Skip fight';
  return show.kind === 'results' ? 'Skip results' : null;
}

/**
 * Skips the rest of the fight to its results, or the rest of the results, so the person has
 * finished watching and the server can move on. The game plays the same either way.
 */
export function skip(flow: PlayFlow, now: number): void {
  const { show } = flow;
  if (show.kind === 'fight') flow.showResults(show.round, now);
  else if (show.kind === 'results') flow.update(0, show.until);
}
