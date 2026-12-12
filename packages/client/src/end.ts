import { UNITS, type GiftId, type OwnedUnit, type TraitId } from '@lotr-tactics/sim';
import type { PublicPlayer } from '@lotr-tactics/server';
import { standings } from './flow.js';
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

export interface EndTrait {
  readonly trait: TraitId;
  readonly count: number;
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
  const name = (u: OwnedUnit) => UNITS[u.unitId].name;
  return [...units].sort((a, b) => UNITS[b.unitId].cost - UNITS[a.unitId].cost || b.star - a.star || name(a).localeCompare(name(b)));
}

export function endPlayers(players: readonly PublicPlayer[], boards: LastBoards): EndPlayer[] {
  return standings(players).map((p) => {
    const board = boards.of(p);
    const traits = traitRows(board.units, board.gifts)
      .filter((row) => row.level !== null)
      .map((row) => ({ trait: row.trait, count: row.count }));
    return { seat: p.seat, placement: p.placement, hp: p.hp, level: board.level, units: strongestFirst(board.units), traits };
  });
}

export function podiumStep(placement: number | null): string {
  return placement === null ? 'still-in' : `rank-${placement}`;
}

export function podiumOrder<T>(top: readonly T[]): T[] {
  return [top[1], top[0], top[2]].filter((p) => p !== undefined);
}
