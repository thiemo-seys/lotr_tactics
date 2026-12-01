// Tick timing (docs/sim-spec.md section 6.1).

import { OVERTIME, TICKS_PER_SECOND, TIMING } from '../data/rules.js';

/** Converts a duration from the data files into ticks. */
export function toTicks(seconds: number): number {
  return Math.round(seconds * TICKS_PER_SECOND);
}

/** The first tick of overtime. */
export const OVERTIME_START_TICK = toTicks(TIMING.fightSeconds);

/** If both teams are still alive after this tick, the fight is a draw. */
export const LAST_TICK = toTicks(TIMING.fightSeconds + TIMING.overtimeSeconds) - 1;

/** Full seconds of overtime by a tick: 0 before overtime and in its first second. */
export function overtimeSeconds(tick: number): number {
  return tick < OVERTIME_START_TICK ? 0 : Math.floor((tick - OVERTIME_START_TICK) / TICKS_PER_SECOND);
}

/** Overtime's Attack Speed bonus on a tick, as a percent added to the unit's other bonuses. */
export function overtimeAttackSpeedPct(tick: number): number {
  return OVERTIME.attackSpeedPctPerSecond * overtimeSeconds(tick);
}

/** How much overtime cuts the healing and shielding units receive on a tick, in percent. */
export function overtimeHealShieldCutPct(tick: number): number {
  return Math.min(OVERTIME.healShieldCutPctPerSecond * overtimeSeconds(tick), OVERTIME.maxHealShieldCutPct);
}

/** How much overtime shortens the stuns and slows put on units on a tick, in percent. */
export function overtimeCrowdControlCutPct(tick: number): number {
  return Math.min(OVERTIME.crowdControlCutPctPerSecond * overtimeSeconds(tick), OVERTIME.maxCrowdControlCutPct);
}
