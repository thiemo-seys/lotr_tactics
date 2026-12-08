// The end of the game on the play page (docs/game-spec.md section 12, End): the standings, the top
// three on a podium, and the person's Fellowship, the board they ended the game with. A player's
// units go back to the pool when they are eliminated (section 9.9, step 6), so each player's last
// board is remembered from the states seen while they were still in. No Three.js or DOM, so it can
// be tested.

import { UNITS, type GiftId, type OwnedUnit, type TraitId } from '@lotr-tactics/sim';
import type { PublicPlayer } from '@lotr-tactics/server';
import { standings } from './flow.js';
import { traitRows } from './traits.js';

/** A player's board as the end shows it: the units on it, and the Gifts and level that go with it. */
export interface LastBoard {
  readonly units: readonly OwnedUnit[];
  readonly gifts: readonly GiftId[];
  readonly level: number;
}

function boardOf(p: PublicPlayer): LastBoard {
  return { units: p.board.filter((unit) => unit !== null), gifts: p.gifts, level: p.level };
}

/** Each player's last board, from the states of one game. */
export class LastBoards {
  private game: string | null = null;
  private seen: readonly PublicPlayer[] | null = null;
  private readonly boards = new Map<number, LastBoard>();

  /** Remembers the board of each player still in, in the game `game`; a new game, or none, forgets the last one's. */
  see(game: string | null, players: readonly PublicPlayer[] | null): void {
    if (game !== this.game) {
      this.game = game;
      this.boards.clear();
    }
    if (players === null || players === this.seen) return;
    this.seen = players;
    for (const p of players) if (p.placement === null) this.boards.set(p.seat, boardOf(p));
  }

  /** The board a player has, or, once theirs has gone back to the pool, the last one seen while they were in. */
  of(p: PublicPlayer): LastBoard {
    const now = boardOf(p);
    if (now.units.length > 0 || p.placement === null) return now;
    return this.boards.get(p.seat) ?? now;
  }
}

/** An active trait on a board, as the trait tracker counts it. */
export interface EndTrait {
  readonly trait: TraitId;
  readonly count: number;
}

export interface EndPlayer {
  readonly seat: number;
  /** Null for a player still in, while the game goes on without the person. */
  readonly placement: number | null;
  readonly hp: number;
  readonly level: number;
  /** Strongest first (`strongestFirst`). */
  readonly units: readonly OwnedUnit[];
  /** In the trait tracker's order, the furthest up their breakpoints first. */
  readonly traits: readonly EndTrait[];
}

/** Units by cost, then star level, highest first, then by name. */
export function strongestFirst(units: readonly OwnedUnit[]): OwnedUnit[] {
  const name = (u: OwnedUnit) => UNITS[u.unitId].name;
  return [...units].sort((a, b) => UNITS[b.unitId].cost - UNITS[a.unitId].cost || b.star - a.star || name(a).localeCompare(name(b)));
}

/** Every player in standings order, each with their last board. */
export function endPlayers(players: readonly PublicPlayer[], boards: LastBoards): EndPlayer[] {
  return standings(players).map((p) => {
    const board = boards.of(p);
    const traits = traitRows(board.units, board.gifts)
      .filter((row) => row.level !== null)
      .map((row) => ({ trait: row.trait, count: row.count }));
    return { seat: p.seat, placement: p.placement, hp: p.hp, level: board.level, units: strongestFirst(board.units), traits };
  });
}

/** The step a player stands on: their place's, or a plain one while they are still in and have no place yet. */
export function podiumStep(placement: number | null): string {
  return placement === null ? 'still-in' : `rank-${placement}`;
}

/** The top three as a podium shows them from left to right: second, first, third. */
export function podiumOrder<T>(top: readonly T[]): T[] {
  return [top[1], top[0], top[2]].filter((p) => p !== undefined);
}
