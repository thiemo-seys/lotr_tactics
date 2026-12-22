import { DELETED_PLAYER, GUEST } from './account.js';
import type { ActiveTrait, BoardUnit, RoundPoint } from './chronicle.js';
import { leftEarly } from './played-game.js';

export interface PastGameLine {
  readonly id: string;
  readonly startedAt: string;
  readonly seconds: number;
  readonly botsOnly: boolean;
  readonly place: number | null;
  readonly left: RoundPoint | null;
  readonly board: readonly BoardUnit[];
  readonly traits: readonly ActiveTrait[];
}

export interface PastGames {
  readonly games: readonly PastGameLine[];
  readonly more: string | null;
}

export type PastPlayerKind = 'account' | 'guest' | 'deleted' | 'bot';

export interface PastSeat {
  readonly seat: number;
  readonly kind: PastPlayerKind;
  readonly name: string;
  readonly you: boolean;
  readonly place: number | null;
  readonly left: RoundPoint | null;
  readonly level: number;
  readonly board: readonly BoardUnit[];
  readonly traits: readonly ActiveTrait[];
  readonly gifts: readonly string[];
}

export interface PastGame {
  readonly startedAt: string;
  readonly seconds: number;
  readonly botsOnly: boolean;
  readonly seats: readonly PastSeat[];
}

export interface SeatFacts {
  readonly place: number | null;
  readonly left_stage: number | null;
  readonly left_round: number | null;
  readonly disconnects: number;
  readonly rejoins: number;
}

export interface StoredSeat extends SeatFacts {
  readonly seat: number;
  readonly person: boolean;
  readonly player_id: string | null;
  readonly player_deleted: boolean;
  readonly name: string | null;
  readonly level: number;
  readonly board: readonly BoardUnit[];
  readonly traits: readonly ActiveTrait[];
  readonly gifts: readonly string[];
}

export function howItEnded(seat: SeatFacts): { readonly place: number | null; readonly left: RoundPoint | null } {
  const left = seat.left_stage === null || seat.left_round === null ? null : { stage: seat.left_stage, round: seat.left_round };
  return leftEarly({ ...seat, left }) ? { place: null, left } : { place: seat.place, left: null };
}

export function pastSeats(stored: readonly StoredSeat[], me: string): PastSeat[] {
  let bots = 0;
  const seats = [...stored]
    .sort((a, b) => a.seat - b.seat)
    .map((seat): PastSeat => {
      const { kind, name } = whoSat(seat, () => ++bots);
      return { seat: seat.seat, kind, name, you: seat.player_id === me, ...howItEnded(seat), level: seat.level, board: seat.board, traits: seat.traits, gifts: seat.gifts };
    });
  return seats.sort((a, b) => rank(a) - rank(b) || lastedTo(b) - lastedTo(a) || a.seat - b.seat);
}

function whoSat(seat: StoredSeat, nextBot: () => number): { readonly kind: PastPlayerKind; readonly name: string } {
  if (!seat.person) return { kind: 'bot', name: `Bot ${nextBot()}` };
  if (seat.name !== null) return { kind: 'account', name: seat.name };
  return seat.player_deleted ? { kind: 'deleted', name: DELETED_PLAYER } : { kind: 'guest', name: GUEST };
}

function rank({ place, left }: PastSeat): number {
  return left !== null ? Infinity : (place ?? 0);
}

function lastedTo({ left }: PastSeat): number {
  return left === null ? 0 : left.stage * 100 + left.round;
}
