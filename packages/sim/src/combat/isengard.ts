// The breeding pits, the Isengard trait in a fight (docs/sim-spec.md section 12.3): each of a team's
// stacks, raised by the game layer before the fight and passed in as `CombatInput.pits`, gives its
// Isengard units flat max Health and a damage amp while the trait is active. Pure queries; nothing
// is drawn from the generator.

import { PITS, type OriginId } from '../data/traits.js';
import type { TraitLevels } from './traits.js';

/** Whether the pits act for a unit of this origin on a team with these trait levels. */
function bred(origin: OriginId | null, levels: TraitLevels): boolean {
  return origin === 'isengard' && levels.isengard !== undefined;
}

/** The flat max Health the pits give a unit at tick 0, with its other static bonuses (section 7.4). */
export function pitsHealth(origin: OriginId | null, levels: TraitLevels, pits: number): number {
  return bred(origin, levels) ? pits * PITS.healthPerStack : 0;
}

/** The damage amp the pits give a source on all the damage it deals (section 9.1). */
export function pitsAmpPct(origin: OriginId | null, levels: TraitLevels, pits: number): number {
  return bred(origin, levels) ? pits * PITS.ampPctPerStack : 0;
}
