// Buffs, slows and reductions in a fight as living auras (docs/viewer-spec.md section 5, Statuses,
// Living auras): how far through each aura is at a display time. Effects (effects.ts) keeps the
// auras as its status rings, one for each unit and kind, a newer status of a kind keeping it to the
// later end and a death ending it; fx-auras.ts draws them on the board and aura-skins.ts over the
// models. Each is a function of display time and allocates nothing. No Three.js and no DOM, so it
// can be tested.

import { TICKS_PER_SECOND } from '@lotr-tactics/sim';
import { AURA_LOOKS } from './aura-looks.js';
import { clamp01, easeIn, easeOut, kick, smooth } from './easing.js';
import type { StatusRing } from './effect-types.js';

const T = TICKS_PER_SECOND;

/** An aura at a moment (`auraInto`). */
export interface AuraState {
  /** How strong it is, from 0 to 1: in over AURA_LOOKS.in from its status, out over AURA_LOOKS.out before its end. */
  strength: number;
  /** Its landing's flash, from 1 just after its status to 0 by AURA_LOOKS.land. */
  landed: number;
  /** Seconds since its status. */
  age: number;
  /** How far its ground has spread, from 0 to 1: opening as it lands, and for a slow's frost drawing back as it ends. */
  spread: number;
  /** How far through its going it is, from 0 until AURA_LOOKS.out before its end to 1 at it. */
  ending: number;
}

/** One of an aura's looping pieces, a mote or a flake, at a moment (`cycleInto`). */
export interface CycleState {
  /** How far through its cycle it is, from 0 to 1. */
  x: number;
  /** Which cycle it is, counting from the aura's start, to scatter each its own way. */
  n: number;
}

/** Whether `ring` shows at `time`, and if so how far through it is, into `out`. */
export function auraInto(out: AuraState, ring: StatusRing, time: number): boolean {
  if (time < ring.start || time >= ring.end) return false;
  const age = (time - ring.start) / T;
  const left = (ring.end - time) / T;
  const going = Math.min(AURA_LOOKS.out, (ring.end - ring.start) / T / 2);
  out.age = age;
  out.ending = going <= 0 ? 1 : clamp01(1 - left / going);
  out.strength = easeOut(age / AURA_LOOKS.in) * (1 - smooth(out.ending));
  out.landed = kick(age, AURA_LOOKS.land, 0.1);
  const opens = ring.kind === 'buff' ? AURA_LOOKS.buff.open : ring.kind === 'slow' ? AURA_LOOKS.slow.spread : AURA_LOOKS.reduce.spread;
  out.spread = easeOut(age / opens) * (ring.kind === 'slow' ? 1 - easeIn(out.ending) : 1);
  return out.strength > 0.001;
}

/**
 * Which cycle of a looping piece is showing at `time`, each piece `period` seconds long and starting
 * `phase` seconds in, into `out`; false if none, as none starts before the aura does or in its last
 * 0.1 s, so nothing is left halfway as it ends.
 */
export function cycleInto(out: CycleState, ring: StatusRing, time: number, period: number, phase: number): boolean {
  const since = (time - ring.start) / T - phase;
  if (since < 0) return false;
  const n = Math.floor(since / period);
  if (phase + n * period >= (ring.end - ring.start) / T - 0.1) return false;
  out.n = n;
  out.x = since / period - n;
  return true;
}

/** Where the band of light running up a buffed unit's skin is at `time`, in its model's height, from below its feet; far below for none. */
export function sweepAt(ring: StatusRing, time: number, still: boolean): number {
  if (still || ring.kind !== 'buff') return -9;
  const age = (time - ring.start) / T;
  return -0.2 + (age % AURA_LOOKS.buff.sweep) * 1.6;
}
