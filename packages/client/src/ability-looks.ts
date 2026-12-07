// What an ability or a ranged attack looks like, from the fighter's id, and what the looks are worked
// out from (docs/viewer-spec.md section 5, Effects). effects.ts exports these too. No Three.js and no DOM.

import { MONSTERS, UNITS, type AbilityDef, type AbilityStep, type DamageType, type UnitState } from '@lotr-tactics/sim';
import { ABILITY_LOOKS, EFFECTS, SHOT_LOOKS, type AbilityLook, type ShotLook } from './look.js';

/** The look of a unit's or monster's ability: from the table by its id, or its damage type's default. */
export function abilityLook(fighterId: string, damageType: DamageType = 'physical'): AbilityLook {
  return ABILITY_LOOKS[fighterId] ?? EFFECTS.abilityDefault[damageType];
}

/** How a unit's or monster's ranged basic attacks look: from the table by its id, or the default. */
export function shotLook(unitId: string): ShotLook {
  return SHOT_LOOKS[unitId] ?? EFFECTS.shot.default;
}

/** A unit's or monster's ability, if it has one. */
export function abilityOf(unitId: UnitState['unitId']): AbilityDef | null {
  if (unitId in UNITS) return UNITS[unitId as keyof typeof UNITS].ability;
  if (unitId in MONSTERS) return MONSTERS[unitId as keyof typeof MONSTERS].ability ?? null;
  return null;
}

/** Whether a unit or monster is Large (`design.md` section 4), so it can't be lifted or moved. */
export function isLarge(unitId: UnitState['unitId']): boolean {
  if (unitId in UNITS) return UNITS[unitId as keyof typeof UNITS].large === true;
  if (unitId in MONSTERS) return MONSTERS[unitId as keyof typeof MONSTERS].large === true;
  return false;
}

/** The damage type of an ability's first damage or poison, physical if it has neither. */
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
