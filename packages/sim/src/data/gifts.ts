// Gifts of Lothlórien (docs/design.md section 9). The ones that act in a fight are in
// docs/sim-spec.md section 12.5, the rest in docs/game-spec.md section 9.10. All numbers are
// placeholders until balancing. Percentages are whole numbers and durations are in seconds.

import type { ItemStats } from './items.js';
import { GIFT_NAMES } from './names.js';
import type { TraitId } from './traits.js';
import type { Cost } from './units.js';

export type GiftTier = 'silver' | 'gold' | 'mithril';

export type GiftId =
  | 'bilbos-purse'
  | 'second-breakfast'
  | 'pocketses'
  | 'road-goes-ever-on'
  | 'beorns-honey'
  | 'swift-as-the-wind'
  | 'shield-wall'
  | 'high-ground'
  | 'lore-of-the-wise'
  | 'gandalfs-fireworks'
  | 'smaugs-hoard'
  | 'treasure-of-erebor'
  | 'elven-smiths'
  | 'muster-of-rohan'
  | 'hands-of-the-king'
  | 'last-alliance'
  | 'light-of-valinor'
  | 'guard-of-the-citadel'
  | 'quiver-of-lorien'
  | 'horse-lords'
  | 'burglars-contract'
  | 'captains-horn'
  | 'wizards-hat'
  | 'red-book'
  | 'arkenstone'
  | 'celebrimbors-forge'
  | 'mirror-of-galadriel'
  | 'fellowship'
  | 'horn-of-helm'
  | 'march-of-the-ents'
  | 'wisdom-of-the-istari'
  | 'return-of-the-king'
  | 'shire-folk'
  | 'elven-kinship'
  | 'sons-of-durin'
  | 'men-of-the-west'
  | 'eorlingas'
  | 'order-of-wizards'
  | 'pits-of-isengard'
  | 'black-gate'
  | 'ringwraiths-call';

/** What a Gift does in a fight, for the team that has it. Missing fields do nothing. */
export interface GiftCombat {
  /** Which of the team's units get `stats`: every one, or those placed in the front or back row. */
  readonly who?: 'all' | 'front' | 'back';
  readonly stats?: ItemStats;
  /** Extra starting mana, capped at max mana. */
  readonly startMana?: number;
  readonly startShield?: { readonly amount: number; readonly seconds: number };
  /** Healing every second, as a percent of max Health. */
  readonly regenPct?: number;
  /** A damage amp for every unit of the team. */
  readonly damageAmpPct?: number;
  /** A damage amp for every unit of the team, for each distinct origin among its units. */
  readonly damageAmpPctPerOrigin?: number;
  /** Stuns every enemy at combat start. */
  readonly stunEnemiesSeconds?: number;
  /** One more unit towards a trait, if the team has it. */
  readonly crest?: TraitId;
}

/** What a Gift does outside fights, for the player who has it. Missing fields do nothing. */
export interface GiftEconomy {
  /** Given when picked. */
  readonly gold?: number;
  readonly components?: number;
  readonly combinedItems?: number;
  readonly units?: { readonly cost: Cost; readonly count: number };
  /** Lasting. */
  readonly xpPerRound?: number;
  readonly freeRerollsPerRound?: number;
  readonly maxInterest?: number;
  /** Shops roll with the odds of this many levels higher. */
  readonly shopLevels?: number;
}

export interface GiftDef {
  readonly name: string;
  readonly tier: GiftTier;
  readonly combat?: GiftCombat;
  readonly economy?: GiftEconomy;
}

/** The rounds that offer Gifts, keyed by "stage-round", and the tier they offer. */
export const GIFT_ROUNDS: Readonly<Record<string, GiftTier>> = { '2-1': 'silver', '3-2': 'gold', '4-2': 'mithril' };

export const GIFT_OFFER = {
  options: 3,
  rerolls: 1,
  /** An offer holds at most this many crests. */
  maxCrests: 1,
} as const;

const crest = (name: string, tier: GiftTier, trait: TraitId): GiftDef => ({ name, tier, combat: { crest: trait } });

export const GIFTS: { readonly [K in GiftId]: GiftDef } = {
  'bilbos-purse': { name: GIFT_NAMES['bilbos-purse'], tier: 'silver', economy: { gold: 12 } },
  'second-breakfast': { name: GIFT_NAMES['second-breakfast'], tier: 'silver', economy: { freeRerollsPerRound: 1 } },
  pocketses: { name: GIFT_NAMES.pocketses, tier: 'silver', economy: { components: 2 } },
  'road-goes-ever-on': { name: GIFT_NAMES['road-goes-ever-on'], tier: 'silver', economy: { xpPerRound: 2 } },
  'beorns-honey': { name: GIFT_NAMES['beorns-honey'], tier: 'silver', combat: { stats: { health: 120 } } },
  'swift-as-the-wind': { name: GIFT_NAMES['swift-as-the-wind'], tier: 'silver', combat: { stats: { attackSpeedPct: 10 } } },
  'shield-wall': { name: GIFT_NAMES['shield-wall'], tier: 'silver', combat: { who: 'front', stats: { armor: 20, magicResist: 20 } } },
  'high-ground': { name: GIFT_NAMES['high-ground'], tier: 'silver', combat: { who: 'back', stats: { attackDamagePct: 15 } } },
  'lore-of-the-wise': { name: GIFT_NAMES['lore-of-the-wise'], tier: 'silver', combat: { stats: { abilityPower: 15 } } },
  'gandalfs-fireworks': { name: GIFT_NAMES['gandalfs-fireworks'], tier: 'silver', combat: { startMana: 15 } },

  'smaugs-hoard': { name: GIFT_NAMES['smaugs-hoard'], tier: 'gold', economy: { gold: 25 } },
  'treasure-of-erebor': { name: GIFT_NAMES['treasure-of-erebor'], tier: 'gold', economy: { maxInterest: 3 } },
  'elven-smiths': { name: GIFT_NAMES['elven-smiths'], tier: 'gold', economy: { combinedItems: 1 } },
  'muster-of-rohan': { name: GIFT_NAMES['muster-of-rohan'], tier: 'gold', economy: { units: { cost: 3, count: 2 } } },
  'hands-of-the-king': { name: GIFT_NAMES['hands-of-the-king'], tier: 'gold', combat: { regenPct: 1 } },
  'last-alliance': { name: GIFT_NAMES['last-alliance'], tier: 'gold', combat: { damageAmpPct: 8 } },
  'light-of-valinor': { name: GIFT_NAMES['light-of-valinor'], tier: 'gold', combat: { startShield: { amount: 200, seconds: 8 } } },
  'guard-of-the-citadel': crest(GIFT_NAMES['guard-of-the-citadel'], 'gold', 'guardian'),
  'quiver-of-lorien': crest(GIFT_NAMES['quiver-of-lorien'], 'gold', 'archer'),
  'horse-lords': crest(GIFT_NAMES['horse-lords'], 'gold', 'rider'),
  'burglars-contract': crest(GIFT_NAMES['burglars-contract'], 'gold', 'burglar'),
  'captains-horn': crest(GIFT_NAMES['captains-horn'], 'gold', 'captain'),
  'wizards-hat': crest(GIFT_NAMES['wizards-hat'], 'gold', 'sorcerer'),
  'red-book': crest(GIFT_NAMES['red-book'], 'gold', 'sage'),

  arkenstone: { name: GIFT_NAMES.arkenstone, tier: 'mithril', economy: { gold: 40 } },
  'celebrimbors-forge': { name: GIFT_NAMES['celebrimbors-forge'], tier: 'mithril', economy: { combinedItems: 2 } },
  'mirror-of-galadriel': { name: GIFT_NAMES['mirror-of-galadriel'], tier: 'mithril', economy: { shopLevels: 1 } },
  fellowship: { name: GIFT_NAMES.fellowship, tier: 'mithril', combat: { damageAmpPctPerOrigin: 4 } },
  'horn-of-helm': { name: GIFT_NAMES['horn-of-helm'], tier: 'mithril', combat: { stunEnemiesSeconds: 1.5 } },
  'march-of-the-ents': {
    name: GIFT_NAMES['march-of-the-ents'],
    tier: 'mithril',
    combat: { stats: { health: 300, armor: 30, magicResist: 30 } },
  },
  'wisdom-of-the-istari': { name: GIFT_NAMES['wisdom-of-the-istari'], tier: 'mithril', combat: { stats: { abilityPower: 30 }, startMana: 20 } },
  'return-of-the-king': { name: GIFT_NAMES['return-of-the-king'], tier: 'mithril', economy: { units: { cost: 5, count: 1 } } },
  'shire-folk': crest(GIFT_NAMES['shire-folk'], 'mithril', 'hobbit'),
  'elven-kinship': crest(GIFT_NAMES['elven-kinship'], 'mithril', 'elf'),
  'sons-of-durin': crest(GIFT_NAMES['sons-of-durin'], 'mithril', 'dwarf'),
  'men-of-the-west': crest(GIFT_NAMES['men-of-the-west'], 'mithril', 'gondor'),
  eorlingas: crest(GIFT_NAMES.eorlingas, 'mithril', 'rohan'),
  'order-of-wizards': crest(GIFT_NAMES['order-of-wizards'], 'mithril', 'istari'),
  'pits-of-isengard': crest(GIFT_NAMES['pits-of-isengard'], 'mithril', 'isengard'),
  'black-gate': crest(GIFT_NAMES['black-gate'], 'mithril', 'mordor'),
  'ringwraiths-call': crest(GIFT_NAMES['ringwraiths-call'], 'mithril', 'nazgul'),
};

export const GIFT_IDS = Object.keys(GIFTS) as GiftId[];
