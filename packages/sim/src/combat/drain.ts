// Gríma's mana drain, the `drainMana` effect (docs/sim-spec.md section 10.3): each unit the step
// reaches loses mana, never going below 0. Moved out of combat.ts to keep it within its size budget.
// Takes nothing from the generator.

import type { DrainEvent } from './events.js';
import type { Unit } from './fighters.js';

/**
 * Each living unit of `units`, in order, loses up to `amount` mana, with a `drain` event naming
 * `caster` and what it lost; a unit at 0 mana loses none and emits nothing. Returns the events.
 */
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
