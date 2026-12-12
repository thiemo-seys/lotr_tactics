import type { DrainEvent } from './events.js';
import type { Unit } from './fighters.js';

export function drainMana(caster: Unit, units: readonly Unit[], amount: number, tick: number): DrainEvent[] {
  const events: DrainEvent[] = [];
  for (const target of units) {
    const lost = Math.min(target.mana, amount);
    if (!target.alive || lost <= 0) continue;
    target.mana -= lost;
    events.push({ type: 'drain', tick, source: caster.id, target: target.id, amount: lost });
  }
  return events;
}
