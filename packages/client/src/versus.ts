import type { FightRecord } from '@lotr-tactics/server';
import { clamp01 } from './easing.js';
import { FIGHT_OPENING } from './opening.js';

export interface Foe {
  readonly seat: number;
  readonly ghost: boolean;
}

export function foeOf(fight: FightRecord, seat: number): Foe | null {
  if (fight.kind === 'pve' || fight.away === null) return null;
  return { seat: fight.home === seat ? fight.away : fight.home, ghost: fight.kind === 'ghost' };
}

export function sideName(name: string, ghost: boolean, you: boolean): { readonly lead: string | null; readonly name: string } {
  if (!ghost) return { lead: null, name };
  return you ? { lead: null, name: 'Your ghost' } : { lead: 'Ghost of', name };
}

export const VERSUS = { enter: 0.24, leave: 0.2, seconds: FIGHT_OPENING.still } as const;

export interface VersusFrame {
  readonly opacity: number;
  readonly apart: number;
}

export function versusFrame(seconds: number, still = false): VersusFrame | null {
  if (seconds < 0 || seconds >= VERSUS.seconds) return null;
  if (still) return { opacity: 1, apart: 0 };
  const entered = clamp01(seconds / VERSUS.enter);
  const left = clamp01((VERSUS.seconds - seconds) / VERSUS.leave);
  return { opacity: Math.min(entered, left), apart: (1 - entered) * (1 - entered) };
}
