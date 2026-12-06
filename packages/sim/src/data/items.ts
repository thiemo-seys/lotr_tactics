// Item components, combined items and the Rings of Power (docs/design.md sections 6 and 9).
// Behaviour is in docs/sim-spec.md sections 12.4 and 12.7. All numbers are placeholders until
// balancing. Percentages are whole numbers and durations are in seconds.

import type { OriginId } from './traits.js';
import { ITEM_NAMES } from './names.js';
import type { BuffStat } from './units.js';

export const COMPONENTS = ['blade', 'bow', 'mail', 'cloak', 'lembas', 'staff'] as const;

export type ComponentId = (typeof COMPONENTS)[number];

export type CombinedItemId =
  | 'anduril'
  | 'black-arrow'
  | 'orcrist'
  | 'sting'
  | 'herugrim'
  | 'glamdring'
  | 'galadhrim-bow'
  | 'grond'
  | 'miruvor'
  | 'kings-banner'
  | 'palantir'
  | 'oakenshield'
  | 'mithril-shirt'
  | 'dragon-helm'
  | 'star-of-elendil'
  | 'elven-cloak'
  | 'elven-rope'
  | 'phial'
  | 'ent-draught'
  | 'athelas'
  | 'wizards-staff';

export type RingOfPowerId = 'narya' | 'nenya' | 'vilya' | 'ring-of-the-seven' | 'ring-of-the-nine';

export type ItemId = ComponentId | CombinedItemId | RingOfPowerId;

/** Stat bonuses for the whole fight. Missing fields are 0. */
export interface ItemStats {
  readonly health?: number;
  readonly attackDamagePct?: number;
  readonly attackSpeedPct?: number;
  readonly armor?: number;
  readonly magicResist?: number;
  readonly abilityPower?: number;
  readonly critChancePct?: number;
}

/** What a combined item does beyond its stats. "Holder" is the unit holding the item. */
export type ItemEffect =
  /** A kill gives a buff for the rest of the fight (Andúril). */
  | { readonly kind: 'buffOnKill'; readonly stat: BuffStat; readonly amount: number }
  /** A damage amp against targets with more max Health than the holder (Black Arrow). */
  | { readonly kind: 'ampVsHealthier'; readonly pct: number }
  /** Once, when the holder's Health first falls below a percent of its max Health (Orcrist, Herugrim). */
  | {
      readonly kind: 'lowHealth';
      readonly belowPct: number;
      readonly untargetableSeconds?: number;
      readonly shield?: { readonly maxHealthPct: number; readonly seconds: number };
      readonly buff: { readonly stat: BuffStat; readonly amount: number };
    }
  /** The holder's ability damage can crit (Sting). */
  | { readonly kind: 'abilityCrit' }
  /** Heals the holder for a percent of all damage it deals (Glamdring). */
  | { readonly kind: 'healOnDamage'; readonly pct: number }
  /** Each basic attack also fires at another enemy in range (Bow of the Galadhrim). */
  | { readonly kind: 'extraAttack'; readonly damagePct: number }
  /** Each basic attack gives a buff for the rest of the fight, up to a number of stacks (Grond). */
  | { readonly kind: 'stackOnAttack'; readonly stat: BuffStat; readonly amount: number; readonly maxStacks: number }
  /** Stun immunity at combat start (Miruvor). */
  | { readonly kind: 'startStunImmune'; readonly seconds: number }
  /** At combat start, the holder and adjacent allies gain a buff for the rest of the fight (King's Banner). */
  | { readonly kind: 'startBuff'; readonly stat: BuffStat; readonly amount: number }
  /** Extra mana for each basic attack (Palantír). */
  | { readonly kind: 'manaOnAttack'; readonly amount: number }
  /** A basic attack that hits the holder deals a percent of its damage back as magic damage (Oakenshield). */
  | { readonly kind: 'reflect'; readonly pct: number }
  /** Less damage taken, and crits against the holder deal normal damage (Mithril Shirt). */
  | { readonly kind: 'damageReduction'; readonly pct: number; readonly critImmune: boolean }
  /** Every second, magic damage to adjacent enemies, a percent of the holder's max Health (Dragon-helm). */
  | { readonly kind: 'burn'; readonly maxHealthPct: number }
  /** At combat start, the holder and adjacent allies gain a shield (Star of Elendil). */
  | { readonly kind: 'startShield'; readonly amount: number; readonly seconds: number }
  /** Every second, the holder heals a percent of its max Health (Elven Cloak). */
  | { readonly kind: 'regen'; readonly maxHealthPct: number }
  /** At combat start, stuns the enemy farthest from the holder (Elven Rope). */
  | { readonly kind: 'startStun'; readonly seconds: number }
  /** Enemies near the holder have less Magic Resist (Phial of Galadriel). */
  | { readonly kind: 'magicResistAura'; readonly pct: number; readonly radius: number }
  /** After each cast, heals the ally with the lowest Health % (Athelas). */
  | { readonly kind: 'healOnCast'; readonly amount: number }
  /** Allies near the holder, the holder included, have more Attack Speed (Narya). */
  | { readonly kind: 'attackSpeedAura'; readonly pct: number; readonly radius: number }
  /** At combat start and every `everySeconds`, the holder and allies near it gain a shield (Nenya). */
  | { readonly kind: 'shieldPulse'; readonly amount: number; readonly radius: number; readonly seconds: number; readonly everySeconds: number }
  /** Every `everySeconds`, heals the ally with the lowest Health %, the holder included (Vilya). */
  | { readonly kind: 'healPulse'; readonly amount: number; readonly everySeconds: number }
  /** Gold for the holder's player after each PvP or PvE round with the holder on the board (the Seven). The game acts on it. */
  | { readonly kind: 'goldPerRound'; readonly gold: number }
  /**
   * The holder is a Nazgûl as well as its own origin, and deals more damage per point of the One
   * Ring's Corruption while a player holds it (the Nine).
   */
  | { readonly kind: 'nazgul'; readonly damagePctPerCorruption: number };

export type RingFamily = 'three' | 'seven' | 'nine';

/** What makes an item a Ring of Power (design.md section 9). */
export interface RingOfPowerDef {
  readonly family: RingFamily;
  /** Copies in a game's supply. */
  readonly copies: number;
  /** On a holder of one of these origins, the effect's numbers are `pct` percent of those listed. */
  readonly kin?: { readonly origins: readonly OriginId[]; readonly pct: number };
}

export interface ItemDef {
  readonly name: string;
  /** The two components a combined item is made from, in the order of `COMPONENTS`. Components have none. */
  readonly recipe: readonly [ComponentId, ComponentId] | null;
  /** The item's own stats. A combined item also has its components' stats (see `itemStats`). */
  readonly stats: ItemStats;
  readonly effect: ItemEffect | null;
  /** Set on the Rings of Power. */
  readonly ringOfPower?: RingOfPowerDef;
}

/** The most items a unit can hold. */
export const MAX_ITEMS = 3;

const component = (name: string, stats: ItemStats): ItemDef => ({ name, recipe: null, stats, effect: null });

const combined = (name: string, recipe: readonly [ComponentId, ComponentId], effect: ItemEffect | null, stats: ItemStats = {}): ItemDef => ({
  name,
  recipe,
  stats,
  effect,
});

/** The Three are stronger on Elves and Istari (design.md section 9). */
const ELVEN_KIN = { origins: ['elf', 'istari'], pct: 150 } as const;

const ring = (name: string, effect: ItemEffect, ringOfPower: RingOfPowerDef): ItemDef => ({ name, recipe: null, stats: {}, effect, ringOfPower });

export const ITEMS: { readonly [K in ItemId]: ItemDef } = {
  blade: component(ITEM_NAMES.blade, { attackDamagePct: 15 }),
  bow: component(ITEM_NAMES.bow, { attackSpeedPct: 15 }),
  mail: component(ITEM_NAMES.mail, { armor: 20 }),
  cloak: component(ITEM_NAMES.cloak, { magicResist: 20 }),
  lembas: component(ITEM_NAMES.lembas, { health: 150 }),
  staff: component(ITEM_NAMES.staff, { abilityPower: 15 }),

  anduril: combined(ITEM_NAMES.anduril, ['blade', 'blade'], { kind: 'buffOnKill', stat: 'attackDamagePct', amount: 15 }),
  'black-arrow': combined(ITEM_NAMES['black-arrow'], ['blade', 'bow'], { kind: 'ampVsHealthier', pct: 30 }),
  orcrist: combined(ITEM_NAMES.orcrist, ['blade', 'mail'], {
    kind: 'lowHealth',
    belowPct: 50,
    untargetableSeconds: 1,
    buff: { stat: 'attackSpeedPct', amount: 40 },
  }),
  sting: combined(ITEM_NAMES.sting, ['blade', 'cloak'], { kind: 'abilityCrit' }, { critChancePct: 25 }),
  herugrim: combined(ITEM_NAMES.herugrim, ['blade', 'lembas'], {
    kind: 'lowHealth',
    belowPct: 50,
    shield: { maxHealthPct: 30, seconds: 5 },
    buff: { stat: 'attackDamagePct', amount: 30 },
  }),
  glamdring: combined(ITEM_NAMES.glamdring, ['blade', 'staff'], { kind: 'healOnDamage', pct: 20 }),
  'galadhrim-bow': combined(ITEM_NAMES['galadhrim-bow'], ['bow', 'bow'], { kind: 'extraAttack', damagePct: 50 }),
  grond: combined(ITEM_NAMES.grond, ['bow', 'mail'], { kind: 'stackOnAttack', stat: 'attackSpeedPct', amount: 5, maxStacks: 20 }),
  miruvor: combined(ITEM_NAMES.miruvor, ['bow', 'cloak'], { kind: 'startStunImmune', seconds: 15 }),
  'kings-banner': combined(ITEM_NAMES['kings-banner'], ['bow', 'lembas'], { kind: 'startBuff', stat: 'attackSpeedPct', amount: 20 }),
  palantir: combined(ITEM_NAMES.palantir, ['bow', 'staff'], { kind: 'manaOnAttack', amount: 5 }),
  oakenshield: combined(ITEM_NAMES.oakenshield, ['mail', 'mail'], { kind: 'reflect', pct: 30 }),
  'mithril-shirt': combined(ITEM_NAMES['mithril-shirt'], ['mail', 'cloak'], { kind: 'damageReduction', pct: 15, critImmune: true }),
  'dragon-helm': combined(ITEM_NAMES['dragon-helm'], ['mail', 'lembas'], { kind: 'burn', maxHealthPct: 2 }),
  'star-of-elendil': combined(ITEM_NAMES['star-of-elendil'], ['mail', 'staff'], { kind: 'startShield', amount: 300, seconds: 8 }),
  'elven-cloak': combined(ITEM_NAMES['elven-cloak'], ['cloak', 'cloak'], { kind: 'regen', maxHealthPct: 2 }),
  'elven-rope': combined(ITEM_NAMES['elven-rope'], ['cloak', 'lembas'], { kind: 'startStun', seconds: 3 }),
  phial: combined(ITEM_NAMES.phial, ['cloak', 'staff'], { kind: 'magicResistAura', pct: 30, radius: 2 }),
  'ent-draught': combined(ITEM_NAMES['ent-draught'], ['lembas', 'lembas'], null, { health: 300 }),
  athelas: combined(ITEM_NAMES.athelas, ['lembas', 'staff'], { kind: 'healOnCast', amount: 200 }),
  'wizards-staff': combined(ITEM_NAMES['wizards-staff'], ['staff', 'staff'], null, { abilityPower: 40 }),

  narya: ring(ITEM_NAMES.narya, { kind: 'attackSpeedAura', pct: 20, radius: 2 }, { family: 'three', copies: 1, kin: ELVEN_KIN }),
  nenya: ring(ITEM_NAMES.nenya, { kind: 'shieldPulse', amount: 120, radius: 2, seconds: 6, everySeconds: 6 }, { family: 'three', copies: 1, kin: ELVEN_KIN }),
  vilya: ring(ITEM_NAMES.vilya, { kind: 'healPulse', amount: 80, everySeconds: 2 }, { family: 'three', copies: 1, kin: ELVEN_KIN }),
  'ring-of-the-seven': ring(ITEM_NAMES['ring-of-the-seven'], { kind: 'goldPerRound', gold: 1 }, {
    family: 'seven',
    copies: 7,
    kin: { origins: ['dwarf'], pct: 200 },
  }),
  'ring-of-the-nine': ring(ITEM_NAMES['ring-of-the-nine'], { kind: 'nazgul', damagePctPerCorruption: 5 }, { family: 'nine', copies: 9 }),
};
