import { UNITS, simulateCombat, type CombatEvent, type GiftId, type OwnedUnit, type Star, type Team, type TraitId, type UnitId } from '@lotr-tactics/sim';
import type { FightRecord, PublicPlayer, RoundRecord } from '@lotr-tactics/server';
import { victorOf, yourFight, yourTeam } from './fights.js';
import { standings } from './standings.js';
import { meterRows } from './meter.js';
import { unitCost, unitName } from './past-content.js';
import { replayDifferences } from './replay.js';
import { traitRows } from './traits.js';

export interface LastBoard {
  readonly units: readonly OwnedUnit[];
  readonly gifts: readonly GiftId[];
  readonly level: number;
}

function boardOf(p: PublicPlayer): LastBoard {
  return { units: p.board.filter((unit) => unit !== null), gifts: p.gifts, level: p.level };
}

export class LastBoards {
  private game: string | null = null;
  private seen: readonly PublicPlayer[] | null = null;
  private readonly boards = new Map<number, LastBoard>();

  see(game: string | null, players: readonly PublicPlayer[] | null): void {
    if (game !== this.game) {
      this.game = game;
      this.boards.clear();
    }
    if (players === null || players === this.seen) return;
    this.seen = players;
    for (const p of players) if (p.placement === null) this.boards.set(p.seat, boardOf(p));
  }

  of(p: PublicPlayer): LastBoard {
    const now = boardOf(p);
    if (now.units.length > 0 || p.placement === null) return now;
    return this.boards.get(p.seat) ?? now;
  }
}

export type TraitMetal = 'bronze' | 'silver' | 'gold';

export interface EndTrait {
  readonly trait: TraitId;
  readonly count: number;
  readonly level: number;
  readonly levels: number;
  readonly metal: TraitMetal;
}

export function traitMetal(level: number, levels: number): TraitMetal {
  return level >= levels - 1 ? 'gold' : level === 0 ? 'bronze' : 'silver';
}

export interface EndPlayer {
  readonly seat: number;
  readonly placement: number | null;
  readonly hp: number;
  readonly level: number;
  readonly units: readonly OwnedUnit[];
  readonly traits: readonly EndTrait[];
}

export function strongestFirst(units: readonly OwnedUnit[]): OwnedUnit[] {
  const name = (u: OwnedUnit) => unitName(u.unitId);
  return [...units].sort((a, b) => unitCost(b.unitId) - unitCost(a.unitId) || b.star - a.star || name(a).localeCompare(name(b)));
}

export function endPlayers(players: readonly PublicPlayer[], boards: LastBoards): EndPlayer[] {
  return standings(players).map((p) => {
    const board = boards.of(p);
    const traits = traitRows(board.units, board.gifts)
      .flatMap((row) => (row.level === null ? [] : [{ trait: row.trait, count: row.count, level: row.level, levels: row.breakpoints.length, metal: traitMetal(row.level, row.breakpoints.length) }]));
    return { seat: p.seat, placement: p.placement, hp: p.hp, level: board.level, units: strongestFirst(board.units), traits };
  });
}

export function podiumStep(placement: number | null): string {
  return placement === null ? 'still-in' : `rank-${placement}`;
}

export function podiumOrder<T>(top: readonly T[]): T[] {
  return [top[1], top[0], top[2]].filter((p) => p !== undefined);
}

export interface RoundName {
  readonly stage: number;
  readonly round: number;
}

export class LastFight {
  private game: string | null = null;
  private fight: FightRecord | null = null;
  private team: Team = 'A';
  private outIn: RoundName | null = null;
  private damage: { readonly fight: FightRecord; readonly mvp: Mvp | null } | null = null;

  see(game: string | null, round: RoundRecord | null, seat: number): void {
    if (game !== this.game) {
      this.game = game;
      this.fight = null;
      this.outIn = null;
      this.damage = null;
    }
    if (round === null) return;
    const fight = yourFight(round, seat);
    if (fight !== null) {
      this.fight = fight;
      this.team = yourTeam(fight, seat);
    }
    if (round.eliminated.includes(seat)) this.outIn = { stage: round.stage, round: round.round };
  }

  get out(): RoundName | null {
    return this.outIn;
  }

  beatenBy(seat: number): number | null {
    return this.fight === null ? null : (victorOf(this.fight, seat)?.seat ?? null);
  }

  mvp(): Mvp | null {
    const { fight } = this;
    if (fight === null) return null;
    if (this.damage?.fight !== fight) {
      const replay = simulateCombat(fight.input);
      this.damage = { fight, mvp: replayDifferences(fight.result, replay).length > 0 ? null : mvpOf(replay.events, this.team) };
    }
    return this.damage.mvp;
  }
}

export interface Mvp {
  readonly unitId: UnitId;
  readonly star: Star;
  readonly share: number;
}

export function mvpOf(events: readonly CombatEvent[], team: Team): Mvp | null {
  const rows = meterRows(events, team, 'dealt');
  const total = rows.reduce((sum, row) => sum + row.total, 0);
  const top = rows.find((row) => Object.hasOwn(UNITS, row.unitId));
  if (total <= 0 || top === undefined || top.total <= 0) return null;
  return { unitId: top.unitId as UnitId, star: top.star, share: Math.round((top.total * 100) / total) };
}

export function mvpIndex(units: readonly OwnedUnit[], mvp: Mvp | null): number {
  if (mvp === null) return -1;
  const same = units.findIndex((u) => u.unitId === mvp.unitId && u.star === mvp.star);
  return same >= 0 ? same : units.findIndex((u) => u.unitId === mvp.unitId);
}
