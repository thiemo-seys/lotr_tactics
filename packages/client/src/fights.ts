import { TIMERS, longestShown, type FightRecord, type MatchView, type RoundRecord } from '@lotr-tactics/server';
import { MONSTERS, UNITS, createCombat, type FighterId, type MonsterId, type Star, type Team, type UnitId } from '@lotr-tactics/sim';

export function yourFight(round: RoundRecord, seat: number): FightRecord | null {
  return round.fights.find((f) => f.home === seat || (f.kind === 'pvp' && f.away === seat)) ?? null;
}

export function yourTeam(fight: FightRecord, seat: number): Team {
  return fight.home === seat ? 'A' : 'B';
}

export interface Victor {
  readonly seat: number | null;
  readonly unit: { readonly unitId: FighterId; readonly star: Star } | null;
}

export function victorOf(fight: FightRecord, seat: number): Victor | null {
  const team = yourTeam(fight, seat);
  const other: Team = team === 'A' ? 'B' : 'A';
  if (fight.result.outcome !== other) return null;
  let unit: Victor['unit'] = null;
  for (const s of fight.result.survivors[other]) {
    if (unit === null || costOf(s.unitId) > costOf(unit.unitId) || (costOf(s.unitId) === costOf(unit.unitId) && s.star > unit.star)) unit = s;
  }
  const opponent = team === 'A' ? fight.away : fight.home;
  return { seat: fight.kind === 'pve' ? null : opponent, unit: unit === null ? null : { unitId: unit.unitId, star: unit.star } };
}

function costOf(id: FighterId): number {
  return Object.hasOwn(UNITS, id) ? UNITS[id as UnitId].cost : MONSTERS[id as MonsterId].cost;
}

export function allFoughtAt(round: RoundRecord, state: MatchView | null, stateAt: number, roundAt: number): number {
  if (state === null || state.stage !== round.stage || state.round !== round.round) return -Infinity;
  if (state.step.kind !== 'fight') return Infinity;
  if (state.step.ms === null) return roundAt + (shownSeconds(round) + TIMERS.fightHold) * 1000;
  return stateAt + state.step.ms - (TIMERS.results + TIMERS.slack) * 1000;
}

const shown = new WeakMap<RoundRecord, number>();

export function shownSeconds(round: RoundRecord): number {
  let seconds = shown.get(round);
  if (seconds === undefined) {
    seconds = longestShown(round.fights.map((f) => ({ result: { finalTick: f.result.finalTick, events: createCombat(f.input).events } })));
    shown.set(round, seconds);
  }
  return seconds;
}
