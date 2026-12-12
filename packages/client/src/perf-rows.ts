// The rows the performance stats give for what a page shows (docs/viewer-spec.md section 6,
// Performance stats): the fight's size, which drives the scene's cost, and on the play page where the
// game is. No DOM, so it can be tested.

import { LAST_TICK } from '@lotr-tactics/sim';
import type { Playback } from './playback.js';
import type { StatRow } from './perf-stats.js';

/** A fight's rows: its units still standing on each side and its events so far, and the tick where the page doesn't show it already. */
export function fightRows(playback: Playback, tick: boolean): StatRow[] {
  const { combat } = playback;
  const alive = { A: 0, B: 0 };
  for (const unit of combat.state.units) if (unit.alive) alive[unit.team]++;
  return [
    ...(tick ? [['Tick', `${combat.tick} of ${LAST_TICK}`] as const] : []),
    ['Units standing', `${alive.A} and ${alive.B}`],
    ['Events', String(combat.events.length)],
  ];
}

/** Where the person is in the play page: what it shows, and in a lobby, which and their seat. */
export function gameRows(show: string, lobby: string | null, seat: number, bots: boolean): StatRow[] {
  return [
    ['Showing', show],
    ...(lobby === null ? [] : [['Lobby', bots ? `${lobby}, against bots` : lobby] as const, ['Seat', String(seat)] as const]),
  ];
}
