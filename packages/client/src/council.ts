// The Council of Elrond's pick order as the play page shows it (docs/game-spec.md section 12,
// Council): each group in turn, its seats with their wax seals, and what each took. No Three.js or
// DOM, so it can be tested.

import type { CouncilState } from '@lotr-tactics/sim';

/** One seat in the pick order. */
export interface OrderSeat {
  readonly seat: number;
  readonly name: string;
  /** What its wax seal shows until it picks. */
  readonly initials: string;
  readonly you: boolean;
  /** The option it took, or null while it hasn't. */
  readonly option: number | null;
}

/** One group in the pick order. */
export interface OrderGroup {
  readonly seats: readonly OrderSeat[];
  /** Whether its turn is over, is now, or is still to come. */
  readonly state: 'done' | 'now' | 'next';
}

/**
 * A name's seal: the first letters of its first and last words, or its first two letters if it has
 * one word, so "Bot 3" is "B3" and "Ann Lee" is "AL". A name with nothing to show is a dot.
 */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter((w) => w !== '');
  if (words.length === 0) return '·';
  const letters = words.length === 1 ? [...words[0]!].slice(0, 2) : [[...words[0]!][0]!, [...words.at(-1)!][0]!];
  return letters.join('').toUpperCase();
}

/**
 * What the Council shows, for putting it away to see the board (see-board.ts): its round, and whether
 * it is the person's turn, so a new Council, or the person's turn starting or ending, brings it back.
 */
export function councilKey(stage: number, round: number, yourTurn: boolean): string {
  return `${stage}-${round}${yourTurn ? ' your turn' : ''}`;
}

/** The Council's groups in pick order, each seat in the order the game gives it, with its name from `name`. */
export function councilOrder(council: CouncilState, you: number, name: (seat: number) => string): OrderGroup[] {
  return council.groups.map((group, i) => ({
    state: i < council.group ? 'done' : i === council.group ? 'now' : 'next',
    seats: group.map((seat) => {
      const option = council.options.findIndex((o) => o.pickedBy === seat);
      const shown = name(seat);
      return { seat, name: shown, initials: initials(shown), you: seat === you, option: option < 0 ? null : option };
    }),
  }));
}

/**
 * The options and seats newly taken since the last call for the same Council, which the page stamps
 * as they come. The first call for a Council stamps nothing, so a page that opens mid-Council
 * doesn't stamp every pick at once.
 */
export class FreshPicks {
  private council = '';
  private seen = new Set<number>();

  /** `key` names the Council, such as its stage and round; returns the options taken since the last call. */
  update(key: string, council: CouncilState): Set<number> {
    const taken = council.options.flatMap((o, i) => (o.pickedBy === null ? [] : [i]));
    const first = key !== this.council;
    const fresh = new Set(first ? [] : taken.filter((i) => !this.seen.has(i)));
    this.council = key;
    this.seen = new Set(taken);
    return fresh;
  }
}
