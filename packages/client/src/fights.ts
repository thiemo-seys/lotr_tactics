// Which fight in a round is a seat's own, which team it played, and who beat it (docs/game-spec.md
// section 12).

import type { FightRecord, RoundRecord } from '@lotr-tactics/server';
import { MONSTERS, UNITS, type FighterId, type MonsterId, type Star, type Team, type UnitId } from '@lotr-tactics/sim';

/** A seat's own fight in a round, if it fought: not a fight against its ghost. */
export function yourFight(round: RoundRecord, seat: number): FightRecord | null {
  return round.fights.find((f) => f.home === seat || (f.kind === 'pvp' && f.away === seat)) ?? null;
}

/** The team a seat played in its fight. */
export function yourTeam(fight: FightRecord, seat: number): Team {
  return fight.home === seat ? 'A' : 'B';
}

/** Who beat a seat in its fight: the other side's seat (null for monsters) and its strongest unit left standing. */
export interface Victor {
  /** The opponent's seat, or the ghost's owner's; null in PvE. */
  readonly seat: number | null;
  /** The strongest of the other side's survivors, or null if none survived. */
  readonly unit: { readonly unitId: FighterId; readonly star: Star } | null;
}

/**
 * Who beat a seat in its fight, if the other side won: the opponent, and its strongest survivor
 * (summons aren't survivors), by cost, then star level, then the first in action-slot order.
 */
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
