import type { SeatOwner } from './account.js';
import type { GameSummary, SeatSummary } from './chronicle.js';
import type { MatchRecord } from './match.js';

export const GAME_KINDS = ['friends', 'bots', 'first'] as const;
export type GameKind = (typeof GAME_KINDS)[number];

export type GameEnd = 'finished' | 'empty' | 'idle' | 'error' | 'stopped';

export interface GameLabel {
  readonly kind: GameKind;
  readonly practice: boolean;
}

export interface PlayedGame extends GameLabel {
  readonly id: string;
  readonly version: string;
  readonly build: string;
  readonly end: GameEnd;
  readonly people: number;
  readonly seconds: number;
  readonly summary: GameSummary;
  readonly owners: readonly SeatOwner[];
  readonly record: MatchRecord;
}

export function gameKind(people: number, firstGame: boolean): GameKind {
  if (firstGame) return 'first';
  return people > 1 ? 'friends' : 'bots';
}

export function playedToTheEnd(seat: Pick<SeatSummary, 'person' | 'place' | 'left'>): boolean {
  return seat.person && seat.place !== null && seat.left === null;
}

export function leftEarly({ place, left, disconnects, rejoins }: Pick<SeatSummary, 'place' | 'left' | 'disconnects' | 'rejoins'>): boolean {
  return left !== null && (place === null || disconnects === rejoins);
}

export function abandoned(end: GameEnd, seats: readonly Pick<SeatSummary, 'person' | 'place' | 'left'>[]): boolean {
  return (end === 'empty' || end === 'idle') && !seats.some(playedToTheEnd);
}
