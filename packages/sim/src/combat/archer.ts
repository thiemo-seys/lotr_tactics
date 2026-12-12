import type { Unit } from './fighters.js';
import { buff, type Happening } from './happenings.js';
import { activeTrait, type TraitLevels } from './traits.js';

export function archerStack(unit: Unit, traits: TraitLevels): Happening[] {
  const archer = activeTrait(traits, 'archer');
  if (archer === undefined || !unit.classes.includes('archer') || unit.archerStacks >= archer.maxStacks) return [];
  unit.archerStacks++;
  return [buff(unit, unit, 'attackSpeedPct', archer.attackSpeedPctPerStack, 'archer')];
}
