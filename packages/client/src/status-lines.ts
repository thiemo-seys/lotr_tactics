import type { CombatEvent, UnitState } from '@lotr-tactics/sim';
import { abilityOf, damageTypeOf } from './ability-looks.js';
import type { IconName } from './icons.js';
import { displayName } from './units.js';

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

function poisonLines(unit: UnitState, events: readonly CombatEvent[]): { readonly icon: 'poison'; readonly text: string }[] {
  return unit.statuses.poisons().map((poison) => {
    const spawn = events.find((e) => e.type === 'spawn' && e.unit === poison.source);
    const type = spawn?.type === 'spawn' ? damageTypeOf(abilityOf(spawn.unitId)) : null;
    return { icon: 'poison', text: `Poisoned by ${unitName(poison.source, events, 'an enemy')}: ${Math.round(poison.value)}${type === null ? '' : ` ${type}`} damage a second` };
  });
}

function graceLine(unit: UnitState, events: readonly CombatEvent[]): { readonly icon: 'grace'; readonly text: string }[] {
  const grace = unit.statuses.grace();
  if (grace === null) return [];
  return [{ icon: 'grace', text: `Grace from ${unitName(grace.source, events)}: survives fatal damage at 1 Health, then heals ${Math.round(grace.heal)}` }];
}

function taunterName(taunter: number, events: readonly CombatEvent[]): string {
  return unitName(taunter, events, 'an enemy');
}

function unitName(unit: number, events: readonly CombatEvent[], unknown = 'an ally'): string {
  const spawn = events.find((e) => e.type === 'spawn' && e.unit === unit);
  return spawn?.type === 'spawn' ? displayName(spawn.unitId) : unknown;
}
