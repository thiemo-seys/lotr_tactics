import { PLAYER } from '../data/economy.js';
import type { ItemId } from '../data/items.js';
import type { UnitId } from '../data/units.js';
import { BOARD_COLS, BOARD_ROWS } from '../hex.js';
import type { Star } from '../types.js';

export const TEAM_ROWS = BOARD_ROWS / 2;

export interface BoardPlace {
  readonly col: number;
  readonly row: number;
}

export type Place = { readonly bench: number } | BoardPlace;

export interface OwnedUnit {
  readonly id: number;
  readonly unitId: UnitId;
  readonly star: Star;
  readonly items: readonly ItemId[];
}

export interface Owner {
  readonly bench: readonly (OwnedUnit | null)[];
  readonly board: readonly (OwnedUnit | null)[];
}

export function boardSlot(place: BoardPlace): number {
  return place.row * BOARD_COLS + place.col;
}

export function boardPlace(slot: number): BoardPlace {
  return { col: slot % BOARD_COLS, row: Math.floor(slot / BOARD_COLS) };
}

export function unitAt(owner: Owner, place: Place): OwnedUnit | null {
  return ('bench' in place ? owner.bench[place.bench] : owner.board[boardSlot(place)]) ?? null;
}

export function placeOf(owner: Owner, id: number): Place | null {
  const board = owner.board.findIndex((u) => u?.id === id);
  if (board >= 0) return boardPlace(board);
  const bench = owner.bench.findIndex((u) => u?.id === id);
  return bench >= 0 ? { bench } : null;
}

export function ownedUnits(owner: Owner): { unit: OwnedUnit; place: Place }[] {
  const units: { unit: OwnedUnit; place: Place }[] = [];
  owner.board.forEach((unit, i) => {
    if (unit !== null) units.push({ unit, place: boardPlace(i) });
  });
  owner.bench.forEach((unit, bench) => {
    if (unit !== null) units.push({ unit, place: { bench } });
  });
  return units;
}

export function samePlace(a: Place, b: Place): boolean {
  if ('bench' in a || 'bench' in b) return 'bench' in a && 'bench' in b && a.bench === b.bench;
  return a.col === b.col && a.row === b.row;
}

export function isPlace(place: unknown): place is Place {
  if (typeof place !== 'object' || place === null) return false;
  if ('bench' in place) return isIndex(place.bench, PLAYER.benchSize);
  return 'col' in place && 'row' in place && isIndex(place.col, BOARD_COLS) && isIndex(place.row, TEAM_ROWS);
}

export function isIndex(value: unknown, length: number): boolean {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) < length;
}
