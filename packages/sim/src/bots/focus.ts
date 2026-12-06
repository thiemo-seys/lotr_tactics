// How a bot picks the traits it builds around, its focus traits (docs/game-spec.md section 11, Focus
// traits). Pure: it reads only what the bot's player can see of their own units and kept stacks.

import type { BotTuning } from '../data/bots.js';
import { TRAITS, type TraitId } from '../data/traits.js';
import { UNITS, type UnitId } from '../data/units.js';

export const TRAIT_IDS = Object.keys(TRAITS) as TraitId[];

/** A unit's origin and classes. */
export function traitsOf(unitId: UnitId): TraitId[] {
  const def = UNITS[unitId];
  return [def.origin, ...def.classes];
}

/** What a player keeps across the game that argues for a trait: the forge's heat and the pits' stacks. */
export interface Kept {
  readonly forgeHeat: number;
  readonly pitsStacks: number;
}

/**
 * The traits to build around in a stage: those with the most distinct units owned, plus taste. Dwarf
 * and Isengard are worth more the earlier they can start, for the forge of Erebor's heat and the
 * breeding pits' stacks, and what is already in the forge or the pits argues for keeping them. Ties
 * go to the order of `TRAITS`.
 */
export function focusTraits(owned: ReadonlySet<UnitId>, taste: ReadonlyMap<TraitId, number>, stage: number, kept: Kept, tuning: BotTuning): TraitId[] {
  const score = new Map(TRAIT_IDS.map((trait) => [trait, taste.get(trait)!]));
  const byStage = (table: readonly number[]) => table[Math.min(stage, table.length) - 1]!;
  const early: Partial<Record<TraitId, number>> = { dwarf: byStage(tuning.dwarfEarly), isengard: byStage(tuning.isengardEarly) };
  for (const id of owned) {
    for (const trait of traitsOf(id)) score.set(trait, score.get(trait)! + 1 + (early[trait] ?? 0));
  }
  score.set('dwarf', score.get('dwarf')! + kept.forgeHeat * tuning.dwarfPerHeat);
  score.set('isengard', score.get('isengard')! + kept.pitsStacks * tuning.isengardPerStack);
  return [...TRAIT_IDS].sort((a, b) => score.get(b)! - score.get(a)!).slice(0, tuning.focusTraits);
}
