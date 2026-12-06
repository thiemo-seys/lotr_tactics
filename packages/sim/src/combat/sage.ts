// Feeding the carry, the Sage trait (docs/sim-spec.md section 12.3): when a Sage's cast goes off,
// the fed unit, its team's living non-summon non-Sage unit that is the best carry by the prey's
// comparison, gains the trait level's mana. Pure queries; the fight gives the mana (combat.ts).

import type { GiftId } from '../data/gifts.js';
import { compareCarry, boardUnits, type Unit } from './fighters.js';
import type { PlacedUnit } from './interface.js';
import { activeTrait, type TraitLevels } from './traits.js';

/** Whether a unit is a Sage: it has the Sage class. */
export function isSage(unit: Pick<Unit, 'classes'>): boolean {
  return unit.classes.includes('sage');
}

/** The mana a Sage's cast feeds with, while its team's Sage trait is active; undefined otherwise. */
export function feedMana(traits: TraitLevels): number | undefined {
  return activeTrait(traits, 'sage')?.mana;
}

/**
 * The fed unit among `units`, the Sage's team's units, as the cast goes off: the living non-summon
 * unit that isn't a Sage holding the most items, ties by `compareCarry`. Null if there is none.
 */
export function fedUnitAmong(units: readonly Unit[]): Unit | null {
  let best: Unit | null = null;
  for (const u of units) {
    if (!u.alive || u.summon || isSage(u)) continue;
    if (best === null || compareCarry(u, best) < 0) best = u;
  }
  return best;
}

/**
 * The unit a board's Sages would feed (sim-spec section 14), as an index into `units`, or null with
 * the Sage trait inactive or no non-Sage unit: worked out as a fight starts the board, with its
 * Gifts and its breeding pits stacks, `pits`.
 */
export function fedUnitOf(units: readonly PlacedUnit[], gifts: readonly GiftId[], pits = 0): number | null {
  const board = boardUnits(units, gifts, 1, pits);
  if (feedMana(board.setup.traits) === undefined) return null;
  return fedUnitAmong(board.units)?.id ?? null;
}
