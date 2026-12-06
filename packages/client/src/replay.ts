// The replay check (docs/server-spec.md section 10): a fight the page replays from its record has to
// end as the server's result says, or the page would show a different fight from the one the game
// decided. No DOM, so it can be tested.

import type { CombatResult } from '@lotr-tactics/sim';
import type { FightRecord } from '@lotr-tactics/server';

/** One field of a fight's result on which the page's replay and the server disagree. */
export interface ReplayDifference {
  readonly field: string;
  readonly sent: unknown;
  readonly replayed: unknown;
}

/** A fight whose replay doesn't match its result, with what is needed to replay it again. */
export interface ReplayMismatch {
  readonly stage: number;
  readonly round: number;
  readonly fight: FightRecord;
  readonly differences: readonly ReplayDifference[];
}

/**
 * Where the page's replay of a fight disagrees with the result it was sent: every field of the sent
 * result, whatever it holds, against the same field of the replay. Empty when they agree.
 */
export function replayDifferences(sent: FightRecord['result'], replayed: CombatResult): ReplayDifference[] {
  const differences: ReplayDifference[] = [];
  const mine = replayed as unknown as Readonly<Record<string, unknown>>;
  for (const [field, value] of Object.entries(sent)) {
    if (!sameValue(value, mine[field])) differences.push({ field, sent: value, replayed: mine[field] });
  }
  return differences;
}

/** Whether two values are the same as JSON would carry them, whatever the order of their keys. */
function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const other = b as readonly unknown[];
    return a.length === other.length && a.every((value, i) => sameValue(value, other[i]));
  }
  const left = Object.entries(a).filter(([, value]) => value !== undefined);
  const right = b as Readonly<Record<string, unknown>>;
  const rightKeys = Object.keys(right).filter((key) => right[key] !== undefined);
  return left.length === rightKeys.length && left.every(([key, value]) => Object.hasOwn(right, key) && sameValue(value, right[key]));
}
