import type { GiftId } from '../data/gifts.js';
import { compareCarry, boardUnits, type Unit } from './fighters.js';
import type { PlacedUnit } from './interface.js';
import { activeTrait, type TraitLevels } from './traits.js';

export function isSage(unit: Pick<Unit, 'classes'>): boolean {
  return unit.classes.includes('sage');
}

export function feedMana(traits: TraitLevels): number | undefined {
  return activeTrait(traits, 'sage')?.mana;
}

export function fedUnitAmong(units: readonly Unit[]): Unit | null {
  let best: Unit | null = null;
  for (const u of units) {
    if (!u.alive || u.summon || isSage(u)) continue;
    if (best === null || compareCarry(u, best) < 0) best = u;
  }
  return best;
}

export function fedUnitOf(units: readonly PlacedUnit[], gifts: readonly GiftId[], pits = 0): number | null {
  const board = boardUnits(units, gifts, 1, pits);
  if (feedMana(board.setup.traits) === undefined) return null;
  return fedUnitAmong(board.units)?.id ?? null;
}
