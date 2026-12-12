import { OVERTIME, TICKS_PER_SECOND, TIMING } from '../data/rules.js';

export function toTicks(seconds: number): number {
  return Math.round(seconds * TICKS_PER_SECOND);
}

export const OVERTIME_START_TICK = toTicks(TIMING.fightSeconds);

export const LAST_TICK = toTicks(TIMING.fightSeconds + TIMING.overtimeSeconds) - 1;

export function overtimeSeconds(tick: number): number {
  return tick < OVERTIME_START_TICK ? 0 : Math.floor((tick - OVERTIME_START_TICK) / TICKS_PER_SECOND);
}

export function overtimeAttackSpeedPct(tick: number): number {
  return OVERTIME.attackSpeedPctPerSecond * overtimeSeconds(tick);
}

export function overtimeHealShieldCutPct(tick: number): number {
  return Math.min(OVERTIME.healShieldCutPctPerSecond * overtimeSeconds(tick), OVERTIME.maxHealShieldCutPct);
}

export function overtimeCrowdControlCutPct(tick: number): number {
  return Math.min(OVERTIME.crowdControlCutPctPerSecond * overtimeSeconds(tick), OVERTIME.maxCrowdControlCutPct);
}
