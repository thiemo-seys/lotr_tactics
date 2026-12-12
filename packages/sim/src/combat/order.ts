import { roll, type Rng } from '../rng.js';
import type { Team } from '../types.js';

export function startingSlots(placements: readonly { readonly col: number; readonly row: number }[]): number[] {
  const ranked = placements.map((p, i) => ({ ...p, i })).sort((a, b) => b.row - a.row || a.col - b.col);
  const slots = new Array<number>(placements.length);
  ranked.forEach((p, slot) => (slots[p.i] = slot));
  return slots;
}

export function firstTeam(rng: Rng): Team {
  return roll(rng, 0.5) ? 'A' : 'B';
}

export function actionOrder<U extends { readonly slot: number; readonly team: Team }>(units: readonly U[], first: Team): U[] {
  return [...units].sort((a, b) => a.slot - b.slot || (a.team === b.team ? 0 : a.team === first ? -1 : 1));
}
