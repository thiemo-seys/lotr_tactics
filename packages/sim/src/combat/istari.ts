import type { Unit } from './fighters.js';
import { buff, type Happening } from './happenings.js';
import { activeTrait, type TraitLevels } from './traits.js';

export function growsPower(unit: Unit, traits: TraitLevels): boolean {
  return unit.origin === 'istari' && traits.istari !== undefined;
}

export function growingPower(caster: Unit, allies: readonly Unit[], traits: TraitLevels): Happening[] {
  const istari = activeTrait(traits, 'istari');
  if (istari === undefined) return [];
  return allies.filter((ally) => ally.origin === 'istari').map((ally) => buff(caster, ally, 'abilityPower', istari.abilityPowerPerCast, 'istari'));
}
