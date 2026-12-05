// Choosing a target (docs/sim-spec.md section 8).

import type { OriginId } from '../data/traits.js';
import { compareHexes, distance, type Hex } from '../hex.js';
import type { Team } from '../types.js';

/** What targeting needs to know about a unit. */
export interface Candidate {
  readonly hex: Hex;
  readonly slot: number;
  /** Null for monsters. */
  readonly origin: OriginId | null;
}

export interface TargetingRules {
  /** The chooser is a Burglar and its team's Burglar trait is active. */
  readonly farthest: boolean;
  /**
   * The chooser is a Nazgûl hunting this prey, its team's Nazgûl trait being active (section 12.3,
   * Hunters of the Ring): it chooses the prey whenever the prey is among the candidates.
   */
  readonly prey?: Candidate | null;
}

/**
 * Picks a target for a unit of `team` at `from`: its prey if it hunts one among the candidates,
 * otherwise the nearest candidate, or the farthest with `rules.farthest`. Ties go to the lower row,
 * then the lower column, in the team's perspective, then the lower slot.
 */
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
