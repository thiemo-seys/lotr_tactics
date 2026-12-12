import type { CombatResult } from '@lotr-tactics/sim';
import type { FightRecord } from '@lotr-tactics/server';

export interface ReplayDifference {
  readonly field: string;
  readonly sent: unknown;
  readonly replayed: unknown;
}

export interface ReplayMismatch {
  readonly stage: number;
  readonly round: number;
  readonly fight: FightRecord;
  readonly differences: readonly ReplayDifference[];
}

export function replayDifferences(sent: FightRecord['result'], replayed: CombatResult): ReplayDifference[] {
  const differences: ReplayDifference[] = [];
  const mine = replayed as unknown as Readonly<Record<string, unknown>>;
  for (const [field, value] of Object.entries(sent)) {
    if (!sameValue(value, mine[field])) differences.push({ field, sent: value, replayed: mine[field] });
  }
  return differences;
}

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
