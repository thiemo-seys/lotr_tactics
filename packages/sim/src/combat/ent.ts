import type { Unit } from './fighters.js';
import { heal, type Happening } from './happenings.js';
import { activeTrait, type TraitLevels } from './traits.js';

export function entRegen(unit: Unit, traits: TraitLevels): Happening[] {
  const ent = activeTrait(traits, 'ent');
  return ent !== undefined && unit.origin === 'ent' ? [heal(unit, unit, (unit.stats.maxHealth * ent.regenPctPerSecond) / 100)] : [];
}
