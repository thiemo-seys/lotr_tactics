import type { Team } from '../types.js';
import type { Unit } from './fighters.js';
import { buff, type Happening } from './happenings.js';
import { activeTrait, type TraitLevels } from './traits.js';

const TEAMS: readonly Team[] = ['A', 'B'];

export function tideOfBattle(fallen: Unit, units: readonly Unit[], traits: Readonly<Record<Team, TraitLevels>>): Happening[] {
  if (fallen.summon) return [];
  return TEAMS.flatMap((team) => {
    const rohan = activeTrait(traits[team], 'rohan');
    if (rohan === undefined) return [];
    return units
      .filter((u) => u.alive && u.team === team && u.origin === 'rohan')
      .map((ally) => buff(fallen, ally, 'attackSpeedPct', rohan.attackSpeedPctPerDeath, 'rohan'));
  });
}
