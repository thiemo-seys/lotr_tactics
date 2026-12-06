// Trait definitions (docs/design.md section 4). Behaviour is in docs/sim-spec.md section 12.3.
// All numbers are placeholders until balancing. Percentages are whole numbers.

import { TRAIT_NAMES } from './names.js';

export type OriginId =
  | 'hobbit'
  | 'elf'
  | 'dwarf'
  | 'gondor'
  | 'rohan'
  | 'istari'
  | 'isengard'
  | 'mordor'
  | 'nazgul'
  | 'ent'
  | 'dark-lord';

export type ClassId = 'guardian' | 'archer' | 'rider' | 'burglar' | 'captain' | 'sorcerer' | 'sage';

export type TraitId = OriginId | ClassId;

/** The values a trait gives at one breakpoint. */
export interface TraitLevels {
  /** Stout hearts: each Hobbit shrugs off its first `shrugs` stuns from the enemy team. */
  hobbit: { health: number; shrugs: number };
  elf: { attackSpeedPct: number; dodgePct: number };
  /** The forge of Erebor: the heat a player's fight gains with the trait active (game-spec 9.4). */
  dwarf: { armor: number; forgeHeat: number };
  gondor: { armor: number; magicResist: number };
  /** The tide of battle: Attack Speed for every non-summon death, on either team. */
  rohan: { attackSpeedPctPerDeath: number };
  /** Growing power: Ability Power for every Istari cast that goes off. */
  istari: { abilityPowerPerCast: number };
  /** The breeding pits: the stacks a player's fight gains with the trait active (game-spec 9.4); what each gives is `PITS`. */
  isengard: { pitsStacks: number };
  mordor: { grunts: number };
  /** Hunters of the Ring: the damage amp on the prey, and on a prey bearing the One Ring. */
  nazgul: { preyAmpPct: number; ringBearerAmpPct: number };
  ent: { regenPctPerSecond: number };
  'dark-lord': { damageAmpPct: number };
  guardian: { shield: number; shieldSeconds: number };
  archer: { attackSpeedPctPerStack: number; maxStacks: number };
  /** The flank charge: once, from `fromSeconds` in, to the farthest enemy within `reach` hexes. */
  rider: { chargeDamage: number; fromSeconds: number; reach: number };
  burglar: { critDamagePct: number };
  captain: { damageAmpPct: number };
  sorcerer: { abilityPower: number };
  /** Feeding the carry: the mana the fed unit gains at each Sage cast that goes off. */
  sage: { mana: number };
}

export interface TraitDef<Level> {
  readonly name: string;
  readonly kind: 'origin' | 'class';
  /** Distinct units needed for each level, lowest first. */
  readonly breakpoints: readonly number[];
  /** The values at each breakpoint, in the same order. */
  readonly levels: readonly Readonly<Level>[];
}

export const TRAITS: { readonly [K in TraitId]: TraitDef<TraitLevels[K]> } = {
  hobbit: {
    name: TRAIT_NAMES.hobbit,
    kind: 'origin',
    breakpoints: [2, 4, 6],
    levels: [
      { health: 100, shrugs: 1 },
      { health: 250, shrugs: 2 },
      { health: 450, shrugs: 3 },
    ],
  },
  elf: {
    name: TRAIT_NAMES.elf,
    kind: 'origin',
    breakpoints: [2, 4],
    levels: [
      { attackSpeedPct: 20, dodgePct: 0 },
      { attackSpeedPct: 45, dodgePct: 20 },
    ],
  },
  dwarf: {
    name: TRAIT_NAMES.dwarf,
    kind: 'origin',
    breakpoints: [2, 3],
    levels: [
      { armor: 30, forgeHeat: 1 },
      { armor: 60, forgeHeat: 2 },
    ],
  },
  gondor: {
    name: TRAIT_NAMES.gondor,
    kind: 'origin',
    breakpoints: [2, 3],
    levels: [
      { armor: 20, magicResist: 20 },
      { armor: 40, magicResist: 40 },
    ],
  },
  rohan: {
    name: TRAIT_NAMES.rohan,
    kind: 'origin',
    breakpoints: [2, 4],
    levels: [{ attackSpeedPctPerDeath: 5 }, { attackSpeedPctPerDeath: 12 }],
  },
  istari: {
    name: TRAIT_NAMES.istari,
    kind: 'origin',
    breakpoints: [2],
    levels: [{ abilityPowerPerCast: 12 }],
  },
  isengard: {
    name: TRAIT_NAMES.isengard,
    kind: 'origin',
    breakpoints: [2, 4],
    levels: [{ pitsStacks: 1 }, { pitsStacks: 2 }],
  },
  mordor: {
    name: TRAIT_NAMES.mordor,
    kind: 'origin',
    breakpoints: [2, 4, 6],
    levels: [{ grunts: 1 }, { grunts: 2 }, { grunts: 4 }],
  },
  nazgul: {
    name: TRAIT_NAMES.nazgul,
    kind: 'origin',
    breakpoints: [2, 3],
    levels: [
      { preyAmpPct: 20, ringBearerAmpPct: 40 },
      { preyAmpPct: 40, ringBearerAmpPct: 80 },
    ],
  },
  ent: {
    name: TRAIT_NAMES.ent,
    kind: 'origin',
    breakpoints: [1],
    levels: [{ regenPctPerSecond: 2 }],
  },
  'dark-lord': {
    name: TRAIT_NAMES['dark-lord'],
    kind: 'origin',
    breakpoints: [1],
    levels: [{ damageAmpPct: 15 }],
  },
  guardian: {
    name: TRAIT_NAMES.guardian,
    kind: 'class',
    breakpoints: [2, 4, 6],
    levels: [
      { shield: 200, shieldSeconds: 8 },
      { shield: 400, shieldSeconds: 8 },
      { shield: 700, shieldSeconds: 8 },
    ],
  },
  archer: {
    name: TRAIT_NAMES.archer,
    kind: 'class',
    breakpoints: [2, 4, 6],
    levels: [
      { attackSpeedPctPerStack: 3, maxStacks: 15 },
      { attackSpeedPctPerStack: 6, maxStacks: 15 },
      { attackSpeedPctPerStack: 10, maxStacks: 15 },
    ],
  },
  rider: {
    name: TRAIT_NAMES.rider,
    kind: 'class',
    breakpoints: [2, 4, 6],
    levels: [
      { chargeDamage: 100, fromSeconds: 2, reach: 3 },
      { chargeDamage: 220, fromSeconds: 2, reach: 3 },
      { chargeDamage: 400, fromSeconds: 2, reach: 3 },
    ],
  },
  burglar: {
    name: TRAIT_NAMES.burglar,
    kind: 'class',
    breakpoints: [2, 4, 6],
    levels: [{ critDamagePct: 20 }, { critDamagePct: 45 }, { critDamagePct: 75 }],
  },
  captain: {
    name: TRAIT_NAMES.captain,
    kind: 'class',
    breakpoints: [2, 4, 6],
    levels: [{ damageAmpPct: 10 }, { damageAmpPct: 20 }, { damageAmpPct: 35 }],
  },
  sorcerer: {
    name: TRAIT_NAMES.sorcerer,
    kind: 'class',
    breakpoints: [2, 4, 6],
    levels: [{ abilityPower: 20 }, { abilityPower: 45 }, { abilityPower: 80 }],
  },
  sage: {
    name: TRAIT_NAMES.sage,
    kind: 'class',
    breakpoints: [2, 4, 6],
    levels: [{ mana: 10 }, { mana: 20 }, { mana: 35 }],
  },
};

/** The breeding pits, the Isengard trait (sim-spec 12.3): what each of a team's stacks gives its Isengard units while the trait is active. */
export const PITS = {
  healthPerStack: 15,
  ampPctPerStack: 1,
} as const;

/** The forge of Erebor, the Dwarf trait outside the fight (game-spec 9.4 and 9.9). */
export const FORGE = {
  /** Heat spent on each item component the forge makes. */
  heatPerComponent: 4,
} as const;
