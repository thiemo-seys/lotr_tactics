// The Rider class's flank charge (docs/sim-spec.md section 12.3): when it is due, and which enemy it
// goes for. Pure queries; the fight makes the charge and lands its damage (combat.ts).

import { distance, isOnBoard, neighbours, type Hex } from '../hex.js';
import { select } from './abilities.js';
import type { Unit } from './fighters.js';
import { toTicks } from './time.js';
import { activeTrait, type TraitLevels } from './traits.js';

/** Whether a Rider's flank charge is due at this act: once a fight, from its trait's start, while its team's trait is active. */
export function flankDue(traits: TraitLevels, unit: Unit, tick: number): boolean {
  const rider = activeTrait(traits, 'rider');
  return rider !== undefined && !unit.flankCharged && unit.classes.includes('rider') && tick >= toTicks(rider.fromSeconds);
}

/** What a flank charge's choice needs of the fight, for the Rider. */
export interface FlankContext {
  /** The enemies targetable to the Rider. */
  readonly enemies: readonly Unit[];
  /** Whether a hex is free for the Rider; its own hex counts as free. */
  readonly isFree: (hex: Hex) => boolean;
  /** The prey it hunts, if it is a hunting Nazgûl. */
  readonly prey: Unit | null;
  /** Its target, choosing one first if it has none, its taunter if it is taunted (section 8). */
  readonly target: () => Unit | null;
}

/**
 * The enemy a Rider's flank charge goes for: its taunter if it is taunted, whether or not it is
 * within reach; otherwise, of the enemies within reach that have a free hex next to them, the prey
 * for a hunting Nazgûl, or else the farthest, in the Rider's perspective; otherwise its current
 * target. Null if it can't choose one.
 */
export function flankEnemy(unit: Unit, reach: number, ctx: FlankContext): Unit | null {
  // An enemy next to the Rider qualifies, as the Rider's own hex counts as free.
  const hasRoom = (enemy: Unit) => neighbours(unit.team, enemy.hex).some((hex) => isOnBoard(hex) && ctx.isFree(hex));
  const within = ctx.enemies.filter((e) => distance(unit.hex, e.hex) <= reach && hasRoom(e));
  return (
    (unit.taunter !== null ? ctx.target() : null) ??
    (ctx.prey !== null && within.includes(ctx.prey) ? ctx.prey : null) ??
    select({ kind: 'farthestEnemyWithin', radius: reach }, { caster: unit, allies: [], enemies: within, target: ctx.target }).units[0] ??
    ctx.target()
  );
}
