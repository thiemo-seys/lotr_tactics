import type { BotTuning } from '../data/bots.js';
import { TRAITS, type TraitId } from '../data/traits.js';
import { UNITS, type UnitId } from '../data/units.js';

export const TRAIT_IDS = Object.keys(TRAITS) as TraitId[];

export function traitsOf(unitId: UnitId): TraitId[] {
  const def = UNITS[unitId];
  return [def.origin, ...def.classes];
}

export interface Kept {
  readonly forgeHeat: number;
  readonly pitsStacks: number;
}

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
