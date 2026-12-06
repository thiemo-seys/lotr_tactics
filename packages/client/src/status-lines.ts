// A fighter's statuses as its card lists them (docs/viewer-spec.md section 5, Statuses). No Three.js
// and no DOM.

import type { CombatEvent, UnitState } from '@lotr-tactics/sim';
import type { IconName } from './icons.js';
import { displayName } from './units.js';

/** Each status the unit has now, with its icon and words; a taunt names its taunter. */
export function statusLines(unit: UnitState, events: readonly CombatEvent[]): { readonly icon: IconName; readonly text: string }[] {
  return [
    ...(unit.statuses.has('stun') ? [{ icon: 'stun' as const, text: 'Stunned' }] : []),
    ...(unit.statuses.has('untargetable') ? [{ icon: 'untargetable' as const, text: 'Untargetable' }] : []),
    ...(unit.statuses.has('stunImmune') ? [{ icon: 'guardian' as const, text: "Can't be stunned" }] : []),
    ...(unit.statuses.has('silence') ? [{ icon: 'silence' as const, text: 'Silenced' }] : []),
    ...(unit.taunter !== null ? [{ icon: 'taunt' as const, text: `Taunted by ${taunterName(unit.taunter, events)}` }] : []),
  ];
}

/** A taunter's name, from its spawn among the fight's events. */
function taunterName(taunter: number, events: readonly CombatEvent[]): string {
  const spawn = events.find((e) => e.type === 'spawn' && e.unit === taunter);
  return spawn?.type === 'spawn' ? displayName(spawn.unitId) : 'an enemy';
}
