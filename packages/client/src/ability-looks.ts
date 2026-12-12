import { MONSTERS, UNITS, type AbilityDef, type AbilityStep, type DamageType, type UnitState } from '@lotr-tactics/sim';
import { ABILITY_LOOKS, EFFECTS, SHOT_LOOKS, type AbilityLook, type ShotLook } from './look.js';

export function abilityLook(fighterId: string, damageType: DamageType = 'physical'): AbilityLook {
  return ABILITY_LOOKS[fighterId] ?? EFFECTS.abilityDefault[damageType];
}

export function shotLook(unitId: string): ShotLook {
  return SHOT_LOOKS[unitId] ?? EFFECTS.shot.default;
}

export function abilityOf(unitId: UnitState['unitId']): AbilityDef | null {
  if (unitId in UNITS) return UNITS[unitId as keyof typeof UNITS].ability;
  if (unitId in MONSTERS) return MONSTERS[unitId as keyof typeof MONSTERS].ability ?? null;
  return null;
}

export function isLarge(unitId: UnitState['unitId']): boolean {
  if (unitId in UNITS) return UNITS[unitId as keyof typeof UNITS].large === true;
  if (unitId in MONSTERS) return MONSTERS[unitId as keyof typeof MONSTERS].large === true;
  return false;
}

export function damageTypeOf(ability: AbilityDef | null): DamageType {
  const first = (steps: readonly AbilityStep[]): DamageType | null => {
    for (const step of steps) {
      if ('steps' in step) {
        const type = first(step.steps);
        if (type !== null) return type;
        continue;
      }
      for (const effect of step.effects) if (effect.kind === 'damage' || effect.kind === 'poison') return effect.type;
    }
    return null;
  };
  return (ability === null ? null : first(ability.steps)) ?? 'physical';
}
