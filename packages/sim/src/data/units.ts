// Unit definitions and abilities (docs/design.md section 5, docs/sim-spec.md sections 7.1 and 10).
// All numbers are placeholders until balancing.
//
// Abilities are data: a list of steps, each picking units with a selector and applying effects to
// them, in order, written with the building blocks in units/build.ts. The units themselves are in
// units/, a file for each origin, and gathered here in the order of sim-spec section 7.1.

import type { TemplateId } from './templates.js';
import { HOBBIT } from './units/hobbit.js';
import { ELF } from './units/elf.js';
import { DWARF } from './units/dwarf.js';
import { GONDOR } from './units/gondor.js';
import { ROHAN } from './units/rohan.js';
import { ISTARI } from './units/istari.js';
import { ISENGARD } from './units/isengard.js';
import { MORDOR } from './units/mordor.js';
import { NAZGUL } from './units/nazgul.js';
import { ENT } from './units/ent.js';
import { DARK_LORD } from './units/dark-lord.js';
import { SUMMON_NAMES } from './names.js';
import type { ClassId, OriginId } from './traits.js';
import type { AbilityDef } from './ability-types.js';

export type * from './ability-types.js';

/** Every unit, in the order of sim-spec section 7.1, which is also the order of `UNITS`. */
export const UNIT_ORDER = [
  'sam',
  'merry',
  'pippin',
  'beregond',
  'hama',
  'grishnakh',
  'sharku',
  'gorbag',
  'frodo',
  'haldir',
  'faramir',
  'gamling',
  'balin',
  'lurtz',
  'radagast',
  'ringwraith',
  'bilbo',
  'gollum',
  'gimli',
  'boromir',
  'eomer',
  'eowyn',
  'ugluk',
  'khamul',
  'legolas',
  'elrond',
  'aragorn',
  'theoden',
  'dain',
  'saruman',
  'gothmog',
  'gandalf',
  'galadriel',
  'witch-king',
  'treebeard',
  'sauron',
  'grima',
  'shagrat',
  'olog-hai',
  'mouth-of-sauron',
  'gloin',
  'bandobras',
  'arwen',
  'alatar',
  'shelob',
] as const;

export type UnitId = (typeof UNIT_ORDER)[number];

export type SummonId = 'orc-grunt' | 'eye-nazgul';

export type Cost = 1 | 2 | 3 | 4 | 5;

export type TweakableStat = 'health' | 'attackDamage' | 'attackSpeed' | 'armor' | 'magicResist';

export interface UnitDef {
  readonly id: UnitId;
  readonly name: string;
  readonly cost: Cost;
  readonly origin: OriginId;
  readonly classes: readonly [ClassId, ...ClassId[]];
  /** The unit's stat template (sim-spec 7.2), named by the unit; its classes don't choose it. */
  readonly template: TemplateId;
  /** The unit's own Range, from 1 to 4, in place of its template's. */
  readonly range?: number;
  /** Treebeard, Sauron, the Olog-hai and Shelob. They can't be displaced (sim-spec 10.6, Displacement); no other fight rule reads it. */
  readonly large?: boolean;
  /** Per-unit adjustments in percent, up to `MAX_STAT_TWEAK_PCT` either way. */
  readonly statTweaks?: Readonly<Partial<Record<TweakableStat, number>>>;
  readonly ability: AbilityDef;
}

export interface SummonDef {
  readonly id: SummonId;
  readonly name: string;
  readonly origin: OriginId;
}

const BY_ORIGIN: Readonly<Record<UnitId, UnitDef>> = { ...HOBBIT, ...ELF, ...DWARF, ...GONDOR, ...ROHAN, ...ISTARI, ...ISENGARD, ...MORDOR, ...NAZGUL, ...ENT, ...DARK_LORD };

export const UNITS: Readonly<Record<UnitId, UnitDef>> = Object.fromEntries(UNIT_ORDER.map((id) => [id, BY_ORIGIN[id]])) as Record<UnitId, UnitDef>;

export const SUMMONS: Readonly<Record<SummonId, SummonDef>> = {
  'orc-grunt': { id: 'orc-grunt', name: SUMMON_NAMES['orc-grunt'], origin: 'mordor' },
  /** Hunts the One Ring's bearer (sim-spec.md section 12.6). */
  'eye-nazgul': { id: 'eye-nazgul', name: SUMMON_NAMES['eye-nazgul'], origin: 'nazgul' },
};
