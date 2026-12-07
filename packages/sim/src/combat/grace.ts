// Grace, the status Arwen's Evenstar gives (docs/sim-spec.md sections 9.1, 10.3 and 12.1): the next
// damage that would bring the unit to 0 Health or below leaves it at 1, and the Grace ends and heals
// it. The status itself is in statuses.ts; the fight gives it in `applyEffects` and asks `save` in
// `dealDamage`, once the shields have absorbed their part. Takes nothing from the generator.

import type { Effect } from '../data/units.js';
import type { StatusEvent } from './events.js';
import type { Unit } from './fighters.js';
import { abilityValue } from './stats.js';
import type { Grace } from './statuses.js';
import { toTicks } from './time.js';

/**
 * Gives a living unit Grace from `caster` as the step lands (section 10.3, `grace`), replacing any it
 * has: its heal worked out now from the caster's cost, star level and Ability Power, before overtime,
 * and its time not shortened by overtime. Returns its `status` event, or null for a dead unit. Nothing
 * shrugs or blocks it.
 */
export function giveGrace(caster: Unit, target: Unit, effect: Extract<Effect, { kind: 'grace' }>, tick: number): StatusEvent | null {
  if (!target.alive) return null;
  const heal = abilityValue('H', effect.pct, caster.cost, caster.star, caster.stats.abilityPower);
  const expiresTick = tick + toTicks(effect.seconds);
  target.statuses.setGrace({ source: caster.id, heal, expiresTick });
  return { type: 'status', tick, source: caster.id, target: target.id, status: 'grace', stat: null, value: heal, expiresTick, trait: null };
}

/**
 * The save (section 9.1, Grace): `taken` is the Health damage would take from `target` after its
 * shields. If that would bring it to 0 or below and it has Grace, the damage takes it only down to
 * 1 and the Grace is spent: returns the Health the damage may take and the Grace that saved it, whose
 * heal the fight then applies, or the Health unchanged and null.
 */
export function save(target: Unit, taken: number): { readonly taken: number; readonly grace: Grace | null } {
  const grace = target.statuses.grace();
  if (grace === null || target.health - taken > 0) return { taken, grace: null };
  target.statuses.spendGrace();
  return { taken: target.health - 1, grace };
}
