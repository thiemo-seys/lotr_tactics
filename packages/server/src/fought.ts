import { fightTotals, fromPlacement, isUnitId, type FightReport, type FightTotals, type Hex, type Star, type Team, type UnitId } from '@lotr-tactics/sim';
import type { BoardUnit, SeatRound } from './chronicle.js';

export interface FoughtUnit extends BoardUnit, FightTotals {}

export interface UnitStageTotals extends FightTotals {
  readonly unitId: UnitId;
  readonly star: Star;
  readonly stage: number;
  readonly fights: number;
  readonly teamDealt: number;
}

export interface OwnFight {
  readonly seat: number;
  readonly fight: FightReport['kind'];
  readonly board: readonly FoughtUnit[];
}

export function ownFights(fights: readonly FightReport[]): OwnFight[] {
  return fights.flatMap((report) => {
    const { kind, home, away } = report;
    const own = [{ seat: home, fight: kind, board: foughtBoard(report, 'A') }];
    return kind === 'pvp' && away !== null ? [...own, { seat: away, fight: kind, board: foughtBoard(report, 'B') }] : own;
  });
}

function foughtBoard({ input, result }: FightReport, team: Team): FoughtUnit[] {
  const hexKey = ({ q, r }: Hex) => `${q}/${r}`;
  const byHex = new Map(fightTotals(result.events).filter(({ spawn }) => spawn.team === team && !spawn.summon).map((totals) => [hexKey(totals.spawn.hex), totals]));
  return input.teams[team].flatMap((placed) => {
    const { unitId, star, items } = placed;
    if (!isUnitId(unitId)) return [];
    const { dealt, taken, healing } = byHex.get(hexKey(fromPlacement(team, placed)))!;
    return [{ unitId, star, items: [...items], dealt, taken, healing }];
  });
}

export function unitStageTotals(rounds: readonly SeatRound[]): UnitStageTotals[] {
  const totals = new Map<string, UnitStageTotals>();
  for (const { stage, fight, board } of rounds) {
    if (fight === null || fight === 'pve') continue;
    const teamDealt = board.reduce((sum, unit) => sum + unit.dealt, 0);
    for (const { unitId, star, dealt, taken, healing } of board) {
      const key = `${unitId}/${star}/${stage}`;
      const before = totals.get(key) ?? { unitId, star, stage, fights: 0, dealt: 0, taken: 0, healing: 0, teamDealt: 0 };
      totals.set(key, {
        ...before,
        fights: before.fights + 1,
        dealt: before.dealt + dealt,
        taken: before.taken + taken,
        healing: before.healing + healing,
        teamDealt: before.teamDealt + teamDealt,
      });
    }
  }
  return [...totals.values()];
}
