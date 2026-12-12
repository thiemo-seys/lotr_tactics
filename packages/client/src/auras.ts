import { TICKS_PER_SECOND } from '@lotr-tactics/sim';
import { AURA_LOOKS } from './aura-looks.js';
import { clamp01, easeIn, easeOut, kick, smooth } from './easing.js';
import type { StatusRing } from './effect-types.js';

const T = TICKS_PER_SECOND;

export interface AuraState {
  strength: number;
  landed: number;
  age: number;
  spread: number;
  ending: number;
}

export interface CycleState {
  x: number;
  n: number;
}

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

export function cycleInto(out: CycleState, ring: StatusRing, time: number, period: number, phase: number): boolean {
  const since = (time - ring.start) / T - phase;
  if (since < 0) return false;
  const n = Math.floor(since / period);
  if (phase + n * period >= (ring.end - ring.start) / T - 0.1) return false;
  out.n = n;
  out.x = since / period - n;
  return true;
}

export function sweepAt(ring: StatusRing, time: number, still: boolean): number {
  if (still || ring.kind !== 'buff') return -9;
  const age = (time - ring.start) / T;
  return -0.2 + (age % AURA_LOOKS.buff.sweep) * 1.6;
}
