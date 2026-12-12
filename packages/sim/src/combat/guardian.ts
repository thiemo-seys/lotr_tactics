import type { Team } from '../types.js';
import type { Unit } from './fighters.js';
import { shield, type Happening } from './happenings.js';
import { activeTrait, type TraitLevels } from './traits.js';

export function guardianShields(units: readonly Unit[], traits: Readonly<Record<Team, TraitLevels>>): Happening[] {
  return units.flatMap((unit) => {
    const guardian = activeTrait(traits[unit.team], 'guardian');
    return guardian !== undefined && unit.classes.includes('guardian') ? [shield(unit, unit, guardian.shield, guardian.shieldSeconds)] : [];
  });
}
