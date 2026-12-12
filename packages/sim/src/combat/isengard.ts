import { PITS, type OriginId } from '../data/traits.js';
import type { TraitLevels } from './traits.js';

function bred(origin: OriginId | null, levels: TraitLevels): boolean {
  return origin === 'isengard' && levels.isengard !== undefined;
}

export function pitsHealth(origin: OriginId | null, levels: TraitLevels, pits: number): number {
  return bred(origin, levels) ? pits * PITS.healthPerStack : 0;
}

export function pitsAmpPct(origin: OriginId | null, levels: TraitLevels, pits: number): number {
  return bred(origin, levels) ? pits * PITS.ampPctPerStack : 0;
}
