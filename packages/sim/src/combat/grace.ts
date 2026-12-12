import type { Effect } from '../data/units.js';
import type { StatusEvent } from './events.js';
import type { Unit } from './fighters.js';
import { abilityValue } from './stats.js';
import type { Grace } from './statuses.js';
import { toTicks } from './time.js';

export function giveGrace(caster: Unit, target: Unit, effect: Extract<Effect, { kind: 'grace' }>, tick: number): StatusEvent | null {
  if (!target.alive) return null;
  const heal = abilityValue('H', effect.pct, caster.cost, caster.star, caster.stats.abilityPower);
  const expiresTick = tick + toTicks(effect.seconds);
  target.statuses.setGrace({ source: caster.id, heal, expiresTick });
  return { type: 'status', tick, source: caster.id, target: target.id, status: 'grace', stat: null, value: heal, expiresTick, trait: null };
}

export function save(target: Unit, taken: number): { readonly taken: number; readonly grace: Grace | null } {
  const grace = target.statuses.grace();
  if (grace === null || target.health - taken > 0) return { taken, grace: null };
  target.statuses.spendGrace();
  return { taken: target.health - 1, grace };
}
