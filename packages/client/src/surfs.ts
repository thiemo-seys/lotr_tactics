import { clamp01, hash } from './easing.js';
import type { StepRecord } from './playback.js';

export const SURF_LOOK = { appear: 4, settle: 9, radius: 0.46, tilt: 0.2, lift: 0.04, wood: 0x8a5a30, rim: 0xd8bf78, boss: 0xe6ebf0, sparks: 36, spark: 0xffc46a, life: 9 } as const;

export interface SurfSpark {
  along: number;
  aside: number;
  height: number;
  size: number;
}

export interface SurfState {
  size: number;
  tilt: number;
}

export function surfAt(steps: readonly StepRecord[], time: number): StepRecord | null {
  const { appear, settle } = SURF_LOOK;
  return steps.findLast((step) => step.slide === true && time >= step.tick - appear && time < step.endTick + settle) ?? null;
}

export function surfInto(out: SurfState, step: StepRecord, time: number): SurfState {
  const { appear, settle, tilt } = SURF_LOOK;
  const grown = clamp01((time - step.tick + appear) / appear);
  const gone = clamp01((time - step.endTick) / settle);
  const under = clamp01((time - step.tick) / appear) * (1 - clamp01((time - step.endTick) / (settle / 3)));
  out.size = grown * (1 - gone * gone);
  out.tilt = tilt * under;
  return out;
}

export function surfSparkInto(out: SurfSpark, step: StepRecord, index: number, time: number): boolean {
  const { sparks, life } = SURF_LOOK;
  const share = (index + hash(step.tick, index)) / sparks;
  const age = (time - step.tick - share * (step.endTick - step.tick)) / life;
  if (age < 0 || age >= 1) return false;
  out.along = share;
  out.aside = (hash(index, 3) - 0.5) * (0.5 + 1.1 * age);
  out.height = 0.05 + (0.35 + 0.5 * hash(index, 5)) * 4 * age * (1 - age) * 0.6;
  out.size = (0.035 + 0.035 * hash(index, 7)) * (1 - age);
  return true;
}
