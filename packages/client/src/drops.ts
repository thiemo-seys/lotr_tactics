import { TICKS_PER_SECOND } from '@lotr-tactics/sim';
import { clamp01 } from './easing.js';
import type { Droppable } from './effect-types.js';
import { EFFECTS } from './look.js';

export const DROP_TICKS = EFFECTS.interrupt.drop * TICKS_PER_SECOND;

export function dropShare(effect: Droppable, time: number): number {
  return effect.dropped === null ? 1 : 1 - clamp01((time - effect.dropped) / DROP_TICKS);
}

export function fizzleColour(colour: number): number {
  const { grey, dull, dim } = EFFECTS.interrupt.fizzle;
  const channel = (shift: number): number => {
    const c = (colour >> shift) & 0xff;
    const g = (grey >> shift) & 0xff;
    return Math.round((c + (g - c) * dull) * dim) << shift;
  };
  return channel(16) | channel(8) | channel(0);
}
