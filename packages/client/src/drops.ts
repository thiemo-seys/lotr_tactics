// A broken cast in a fight (docs/viewer-spec.md section 5, Interrupt): how its wind-up's telegraph,
// aim lines and glow drop to nothing, and the colour its glow fizzles in. Moved out of effects.ts,
// which re-exports them, to keep it within its size budget. No Three.js and no DOM.

import { TICKS_PER_SECOND } from '@lotr-tactics/sim';
import { clamp01 } from './easing.js';
import type { Droppable } from './effect-types.js';
import { EFFECTS } from './look.js';

/** Ticks a broken cast's telegraph, aim lines and glow take to drop to nothing (section 5, Interrupt). */
export const DROP_TICKS = EFFECTS.interrupt.drop * TICKS_PER_SECOND;

/**
 * How much of a wind-up's effect is left at `time`: all of it, unless its cast was interrupted,
 * from when it drops evenly to nothing over DROP_TICKS.
 */
export function dropShare(effect: Droppable, time: number): number {
  return effect.dropped === null ? 1 : 1 - clamp01((time - effect.dropped) / DROP_TICKS);
}

/** A fizzle's colour: the ability's, dulled towards grey by EFFECTS.interrupt.fizzle.dull and dimmed to its `dim`. */
export function fizzleColour(colour: number): number {
  const { grey, dull, dim } = EFFECTS.interrupt.fizzle;
  const channel = (shift: number): number => {
    const c = (colour >> shift) & 0xff;
    const g = (grey >> shift) & 0xff;
    return Math.round((c + (g - c) * dull) * dim) << shift;
  };
  return channel(16) | channel(8) | channel(0);
}
