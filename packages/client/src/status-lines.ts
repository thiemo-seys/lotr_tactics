// A fighter's statuses as its card lists them (docs/viewer-spec.md section 5, Statuses). No Three.js
// and no DOM.

import type { CombatEvent, UnitState } from '@lotr-tactics/sim';
import { abilityOf, damageTypeOf } from './ability-looks.js';
import type { IconName } from './icons.js';
import { displayName } from './units.js';

/**
 * Each status the unit has now, with its icon and words; a taunt names its taunter, Despair its
 * percent, Grace its giver and heal, a poison its poisoner and damage a second, and Wounded its percent.
 */
export function statusLines(unit: UnitState, events: readonly CombatEvent[]): { readonly icon: IconName; readonly text: string }[] {
  return [
    ...(unit.statuses.has('stun') ? [{ icon: 'stun' as const, text: 'Stunned' }] : []),
    ...(unit.statuses.has('untargetable') ? [{ icon: 'untargetable' as const, text: 'Untargetable' }] : []),
    ...(unit.statuses.has('stunImmune') ? [{ icon: 'guardian' as const, text: "Can't be stunned" }] : []),
    ...(unit.statuses.has('silence') ? [{ icon: 'silence' as const, text: 'Silenced' }] : []),
    ...(unit.taunter !== null ? [{ icon: 'taunt' as const, text: `Taunted by ${taunterName(unit.taunter, events)}` }] : []),
    ...(unit.statuses.despairPct() > 0 ? [{ icon: 'despair' as const, text: `In Despair: deals ${unit.statuses.despairPct()}% less damage` }] : []),
    ...graceLine(unit, events),
    ...poisonLines(unit, events),
    ...(unit.statuses.wounded() !== null ? [{ icon: 'wounded' as const, text: `Wounded: receives ${unit.statuses.wounded()!.pct}% less healing` }] : []),
  ];
}

/**
 * A line for each poison on the unit (docs/viewer-spec.md section 4, Unit cards): its poisoner, and
 * the damage a second it holds, rounded as it deals it, in its poisoner's ability's damage type.
 */
function poisonLines(unit: UnitState, events: readonly CombatEvent[]): { readonly icon: 'poison'; readonly text: string }[] {
  return unit.statuses.poisons().map((poison) => {
    const spawn = events.find((e) => e.type === 'spawn' && e.unit === poison.source);
    const type = spawn?.type === 'spawn' ? damageTypeOf(abilityOf(spawn.unitId)) : null;
    return { icon: 'poison', text: `Poisoned by ${unitName(poison.source, events, 'an enemy')}: ${Math.round(poison.value)}${type === null ? '' : ` ${type}`} damage a second` };
  });
}

/** Grace's line (docs/viewer-spec.md section 4, Unit cards): its giver, and the heal it holds, rounded as it heals. */
function graceLine(unit: UnitState, events: readonly CombatEvent[]): { readonly icon: 'grace'; readonly text: string }[] {
  const grace = unit.statuses.grace();
  if (grace === null) return [];
  return [{ icon: 'grace', text: `Grace from ${unitName(grace.source, events)}: survives fatal damage at 1 Health, then heals ${Math.round(grace.heal)}` }];
}

/** A taunter's name, from its spawn among the fight's events. */
function taunterName(taunter: number, events: readonly CombatEvent[]): string {
  return unitName(taunter, events, 'an enemy');
}

/** A unit's name, from its spawn among the fight's events. */
function unitName(unit: number, events: readonly CombatEvent[], unknown = 'an ally'): string {
  const spawn = events.find((e) => e.type === 'spawn' && e.unit === unit);
  return spawn?.type === 'spawn' ? displayName(spawn.unitId) : unknown;
}
