import { distance, isOnBoard, neighbours, type Hex } from '../hex.js';
import { select } from './abilities.js';
import type { Unit } from './fighters.js';
import { toTicks } from './time.js';
import { activeTrait, type TraitLevels } from './traits.js';

export function flankDue(traits: TraitLevels, unit: Unit, tick: number): boolean {
  const rider = activeTrait(traits, 'rider');
  return rider !== undefined && !unit.flankCharged && unit.classes.includes('rider') && tick >= toTicks(rider.fromSeconds);
}

export interface FlankContext {
  readonly enemies: readonly Unit[];
  readonly isFree: (hex: Hex) => boolean;
  readonly prey: Unit | null;
  readonly target: () => Unit | null;
}

export function flankEnemy(unit: Unit, reach: number, ctx: FlankContext): Unit | null {
  const hasRoom = (enemy: Unit) => neighbours(unit.team, enemy.hex).some((hex) => isOnBoard(hex) && ctx.isFree(hex));
  const within = ctx.enemies.filter((e) => distance(unit.hex, e.hex) <= reach && hasRoom(e));
  return (
    (unit.taunter !== null ? ctx.target() : null) ??
    (ctx.prey !== null && within.includes(ctx.prey) ? ctx.prey : null) ??
    select({ kind: 'farthestEnemyWithin', radius: reach }, { caster: unit, allies: [], enemies: within, target: ctx.target }).units[0] ??
    ctx.target()
  );
}
