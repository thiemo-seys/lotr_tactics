// The units the menu shows as new (docs/server-spec.md section 10, Menu): those the version being
// played adds, from its Units section in CHANGELOG.md, with what their panel says of each. No DOM, so
// it can be tested.

import { TRAIT_NAMES, UNITS, type UnitId } from '@lotr-tactics/sim';

/** The menu's new units, at most 3, in the order CHANGELOG.md lists them; empty when a version adds none. */
export const NEW_UNITS: readonly UnitId[] = ['arwen', 'olog-hai', 'mouth-of-sauron'];

export interface NewUnit {
  readonly id: UnitId;
  readonly name: string;
  readonly cost: number;
  /** Its origin's and its classes' names. */
  readonly traits: readonly string[];
}

/** What the menu's panel shows of each new unit. */
export function newUnits(ids: readonly UnitId[] = NEW_UNITS): NewUnit[] {
  return ids.map((id) => {
    const unit = UNITS[id];
    return {
      id,
      name: unit.name,
      cost: unit.cost,
      traits: [unit.origin, ...unit.classes].map((trait) => TRAIT_NAMES[trait]),
    };
  });
}
