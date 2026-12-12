import { LAST_TICK } from '@lotr-tactics/sim';
import type { Playback } from './playback.js';
import type { StatRow } from './perf-stats.js';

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

export function gameRows(show: string, lobby: string | null, seat: number, bots: boolean): StatRow[] {
  return [
    ['Showing', show],
    ...(lobby === null ? [] : [['Lobby', bots ? `${lobby}, against bots` : lobby] as const, ['Seat', String(seat)] as const]),
  ];
}
