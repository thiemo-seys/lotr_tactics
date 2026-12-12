import { ABILITIES, TICKS_PER_SECOND } from '../data/rules.js';
import type { Effect } from '../data/units.js';
import type { StatusEvent } from './events.js';
import type { Unit } from './fighters.js';
import type { QueueEntry } from './queue.js';
import { abilityValue } from './stats.js';
import { toTicks } from './time.js';

export interface PoisonLanding {
  readonly events: readonly StatusEvent[];
  readonly entries: readonly QueueEntry[];
}

export function poison(caster: Unit, target: Unit, effect: Extract<Effect, { kind: 'poison' }>, tick: number): PoisonLanding {
  if (!target.alive) return { events: [], entries: [] };
  const value = abilityValue('D', effect.pct, caster.cost, caster.star, caster.stats.abilityPower);
  const expiresTick = tick + toTicks(effect.seconds);
  target.statuses.addPoison({ source: caster.id, value, expiresTick });
  const wounded = target.statuses.woundBy(caster.id, effect.woundedPct, expiresTick);
  const event = (status: 'poison' | 'wounded', amount: number, expires: number): StatusEvent =>
    ({ type: 'status', tick, source: caster.id, target: target.id, status, stat: null, value: amount, expiresTick: expires, trait: null });
  const every = toTicks(ABILITIES.poisonTickSeconds);
  const perEntry = abilityValue('D', (effect.pct * every) / TICKS_PER_SECOND, caster.cost, caster.star, caster.stats.abilityPower);
  const entries: QueueEntry[] = [];
  for (let dueTick = tick + every; dueTick <= expiresTick; dueTick += every) {
    entries.push({ kind: 'poison', dueTick, source: caster, target, value: perEntry, damageType: effect.type });
  }
  return {
    events: [event('poison', value, expiresTick), event('wounded', wounded.pct, wounded.expiresTick)],
    entries,
  };
}
