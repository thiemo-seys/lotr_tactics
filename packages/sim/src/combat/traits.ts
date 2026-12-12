import { TRAITS, type TraitId, type TraitLevels as TraitValues } from '../data/traits.js';
import { UNITS, type UnitDef, type UnitId } from '../data/units.js';
import { pitsHealth } from './isengard.js';
import type { StatModifiers } from './stats.js';

export type TraitLevels = Partial<Record<TraitId, number>>;

export type TraitCounts = Partial<Record<TraitId, number>>;

export interface Emblem {
  readonly unitId: UnitId;
  readonly trait: TraitId;
}

export function traitCounts(unitIds: readonly UnitId[], crests: readonly TraitId[] = [], emblems: readonly Emblem[] = []): TraitCounts {
  const traitsOf = new Map<UnitId, Set<TraitId>>();
  for (const id of unitIds) if (!traitsOf.has(id)) traitsOf.set(id, new Set([UNITS[id].origin, ...UNITS[id].classes]));
  for (const { unitId, trait } of emblems) traitsOf.get(unitId)?.add(trait);
  const counts: TraitCounts = {};
  for (const traits of traitsOf.values()) for (const trait of traits) counts[trait] = (counts[trait] ?? 0) + 1;
  for (const trait of crests) {
    const count = counts[trait];
    if (count !== undefined) counts[trait] = count + 1;
  }
  return counts;
}

export function traitLevelsOf(counts: TraitCounts): TraitLevels {
  const levels: TraitLevels = {};
  for (const [trait, count] of Object.entries(counts) as [TraitId, number][]) {
    const level = TRAITS[trait].breakpoints.findLastIndex((breakpoint) => breakpoint <= count);
    if (level >= 0) levels[trait] = level;
  }
  return levels;
}

export function traitLevels(unitIds: readonly UnitId[], crests: readonly TraitId[] = [], emblems: readonly Emblem[] = []): TraitLevels {
  return traitLevelsOf(traitCounts(unitIds, crests, emblems));
}

export function activeTrait<K extends TraitId>(levels: TraitLevels, trait: K): Readonly<TraitValues[K]> | undefined {
  const level = levels[trait];
  return level === undefined ? undefined : TRAITS[trait].levels[level];
}

export function hasTrait(unit: UnitDef, trait: TraitId): boolean {
  return unit.origin === trait || (unit.classes as readonly TraitId[]).includes(trait);
}

export function traitModifiers(unit: UnitDef, levels: TraitLevels, inFrontRow: boolean, pits = 0): Partial<StatModifiers> {
  const hobbit = hasTrait(unit, 'hobbit') ? activeTrait(levels, 'hobbit') : undefined;
  const elf = hasTrait(unit, 'elf') ? activeTrait(levels, 'elf') : undefined;
  const dwarf = hasTrait(unit, 'dwarf') ? activeTrait(levels, 'dwarf') : undefined;
  const burglar = hasTrait(unit, 'burglar') ? activeTrait(levels, 'burglar') : undefined;
  const sorcerer = hasTrait(unit, 'sorcerer') ? activeTrait(levels, 'sorcerer') : undefined;
  const gondor = inFrontRow ? activeTrait(levels, 'gondor') : undefined;
  return {
    health: (hobbit?.health ?? 0) + pitsHealth(unit.origin, levels, pits),
    attackSpeedPct: elf?.attackSpeedPct ?? 0,
    dodgePct: elf?.dodgePct ?? 0,
    armor: (dwarf?.armor ?? 0) + (gondor?.armor ?? 0),
    magicResist: gondor?.magicResist ?? 0,
    critDamagePct: burglar?.critDamagePct ?? 0,
    abilityPower: sorcerer?.abilityPower ?? 0,
  };
}
