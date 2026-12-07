// The poison, Shelob's Sting of Shelob's (docs/sim-spec.md sections 9.1, 10.3, 10.6 and 12.1): as the
// `poison` effect lands, its damage a second is worked out and held, the unit gains a `poison` status
// and is Wounded, or its Wounded renewed, and one damage entry a second goes into the fight's queue.
// The statuses themselves are in statuses.ts; the fight lands the effect in `applyEffects` and deals
// each entry's damage in `resolve`, and Wounded's cut is in its `heal`. Takes nothing from the generator.

import { TICKS_PER_SECOND } from '../data/rules.js';
import type { Effect } from '../data/units.js';
import type { StatusEvent } from './events.js';
import type { Unit } from './fighters.js';
import type { QueueEntry } from './queue.js';
import { abilityValue } from './stats.js';
import { toTicks } from './time.js';

/** What a poison landing gives the fight: its two `status` events, `poison` first, and its damage entries, in due order. */
export interface PoisonLanding {
  readonly events: readonly StatusEvent[];
  readonly entries: readonly QueueEntry[];
}

/**
 * Poisons a living unit from `caster` on `tick` (section 10.3, `poison`): its value a second, worked
 * out now as a `damage` hit's raw value would be, from the caster's cost, star level and Ability
 * Power, and not rounded; a `poison` status until `tick + 30s`, not shortened by overtime; Wounded, or
 * its Wounded renewed to the larger percent and the later expiry; and `s` entries, due on `tick + 30`,
 * …, `tick + 30s` (section 10.6, Poisons). Nothing shrugs or blocks it. Nothing for a dead unit.
 */
export function poison(caster: Unit, target: Unit, effect: Extract<Effect, { kind: 'poison' }>, tick: number): PoisonLanding {
  if (!target.alive) return { events: [], entries: [] };
  const value = abilityValue('D', effect.pct, caster.cost, caster.star, caster.stats.abilityPower);
  const expiresTick = tick + toTicks(effect.seconds);
  target.statuses.addPoison({ source: caster.id, value, expiresTick });
  const wounded = target.statuses.woundBy(caster.id, effect.woundedPct, expiresTick);
  const event = (status: 'poison' | 'wounded', amount: number, expires: number): StatusEvent =>
    ({ type: 'status', tick, source: caster.id, target: target.id, status, stat: null, value: amount, expiresTick: expires, trait: null });
  const entries: QueueEntry[] = [];
  for (let dueTick = tick + TICKS_PER_SECOND; dueTick <= expiresTick; dueTick += TICKS_PER_SECOND) {
    entries.push({ kind: 'poison', dueTick, source: caster, target, value, damageType: effect.type });
  }
  return {
    events: [event('poison', value, expiresTick), event('wounded', wounded.pct, wounded.expiresTick)],
    entries,
  };
}
