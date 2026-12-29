import type { OriginId } from '../data/traits.js';
import { compareHexes, distance, type Hex } from '../hex.js';
import type { Team } from '../types.js';

export interface Candidate {
  readonly hex: Hex;
  readonly slot: number;
  readonly origin: OriginId | null;
}

export interface TargetingRules {
  readonly farthest: boolean;
  readonly prey?: Candidate | null;
  readonly bound?: boolean;
}

export function chooseTarget<C extends Candidate>(team: Team, from: Hex, candidates: readonly C[], rules: TargetingRules): C | null {
  const prey = rules.prey ?? null;
  if (prey !== null) {
    const hunted = candidates.find((c) => c === prey);
    if (hunted !== undefined) return hunted;
  }
  const closerFirst = rules.farthest ? -1 : 1;
  let best: C | null = null;
  for (const c of candidates) {
    if (
      best === null ||
      (closerFirst * (distance(from, c.hex) - distance(from, best.hex)) ||
        compareHexes(team, c.hex, best.hex) ||
        c.slot - best.slot) < 0
    ) {
      best = c;
    }
  }
  return best;
}
