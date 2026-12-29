import type { CombatEvent, DamageEvent, HealEvent, ShieldEvent, SpawnEvent } from './events.js';

export type CreditKind = 'dealt' | 'taken' | 'healing';

export interface Credit {
  readonly kind: CreditKind;
  readonly unit: number;
  readonly event: DamageEvent | HealEvent | ShieldEvent;
}

export interface FightTotals {
  readonly dealt: number;
  readonly taken: number;
  readonly healing: number;
}

export function* creditsOf(events: readonly CombatEvent[]): Generator<Credit, void> {
  const credited = new Map<number, number>();
  const unitOf = (unit: number) => credited.get(unit) ?? unit;
  for (const event of events) {
    switch (event.type) {
      case 'spawn':
        credited.set(event.unit, event.owner ?? event.unit);
        break;
      case 'damage':
        yield { kind: 'dealt', unit: unitOf(event.source), event };
        yield { kind: 'taken', unit: unitOf(event.target), event };
        break;
      case 'heal':
      case 'shield':
        yield { kind: 'healing', unit: unitOf(event.source), event };
        break;
    }
  }
}

export function fightTotals(events: readonly CombatEvent[]): (FightTotals & { readonly spawn: SpawnEvent })[] {
  const totals = new Map<number, { readonly spawn: SpawnEvent; dealt: number; taken: number; healing: number }>();
  for (const event of events) {
    if (event.type === 'spawn' && event.owner === null) totals.set(event.unit, { spawn: event, dealt: 0, taken: 0, healing: 0 });
  }
  for (const { kind, unit, event } of creditsOf(events)) {
    const total = totals.get(unit);
    if (total !== undefined) total[kind] += event.amount;
  }
  return [...totals.values()];
}
