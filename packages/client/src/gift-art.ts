// How each Gift of Lothlórien looks on its card in the offer (docs/game-spec.md section 12, Gifts):
// the scene painted behind it and the units standing in it, from their portraits; the pill that says
// what kind of Gift it is and when it acts, from the Gift data; and its effect's sentences with the
// numbers marked out. No Three.js or DOM, so it can be tested.

import { GIFTS, TRAITS, type GiftId, type UnitId } from '@lotr-tactics/sim';
import { TRAIT_ICONS, type IconName } from './icons.js';
import { giftEffects } from './gifts.js';

/** The painted backdrop of a card's art, a gradient in `styles/gift-offer.css` (`.scene-<name>`). */
export type GiftScene = 'shire' | 'plains' | 'dawn' | 'wood' | 'starlight' | 'hoard' | 'forge' | 'stone' | 'fire' | 'shadow';

export interface GiftArt {
  readonly scene: GiftScene;
  /** Up to two units whose portraits stand in the scene, the first on the left; none shows the Gift's kind as an emblem. */
  readonly units: readonly UnitId[];
}

/** Each Gift's art: a scene and the units that belong to its story. */
export const GIFT_ART: { readonly [K in GiftId]: GiftArt } = {
  'bilbos-purse': { scene: 'shire', units: ['bilbo'] },
  'second-breakfast': { scene: 'shire', units: ['pippin', 'merry'] },
  pocketses: { scene: 'stone', units: ['gollum'] },
  'road-goes-ever-on': { scene: 'shire', units: ['frodo', 'sam'] },
  'beorns-honey': { scene: 'plains', units: [] },
  'swift-as-the-wind': { scene: 'wood', units: ['legolas'] },
  'shield-wall': { scene: 'stone', units: ['beregond', 'gimli'] },
  'high-ground': { scene: 'wood', units: ['haldir'] },
  'lore-of-the-wise': { scene: 'starlight', units: ['elrond'] },
  'gandalfs-fireworks': { scene: 'shire', units: ['gandalf'] },
  'smaugs-hoard': { scene: 'hoard', units: ['dain'] },
  'treasure-of-erebor': { scene: 'hoard', units: ['balin', 'gloin'] },
  'elven-smiths': { scene: 'forge', units: [] },
  'muster-of-rohan': { scene: 'plains', units: ['theoden', 'eomer'] },
  'hands-of-the-king': { scene: 'dawn', units: ['aragorn'] },
  'last-alliance': { scene: 'dawn', units: ['elrond', 'aragorn'] },
  'light-of-valinor': { scene: 'starlight', units: ['galadriel'] },
  'guard-of-the-citadel': { scene: 'dawn', units: ['beregond'] },
  'quiver-of-lorien': { scene: 'wood', units: ['haldir'] },
  'horse-lords': { scene: 'plains', units: ['eomer'] },
  'burglars-contract': { scene: 'hoard', units: ['bilbo'] },
  'captains-horn': { scene: 'dawn', units: ['boromir'] },
  'wizards-hat': { scene: 'starlight', units: ['radagast'] },
  'red-book': { scene: 'shire', units: ['frodo'] },
  arkenstone: { scene: 'hoard', units: ['dain'] },
  'celebrimbors-forge': { scene: 'forge', units: [] },
  'mirror-of-galadriel': { scene: 'starlight', units: ['galadriel'] },
  fellowship: { scene: 'dawn', units: ['frodo', 'aragorn'] },
  'horn-of-helm': { scene: 'stone', units: ['theoden', 'gamling'] },
  'march-of-the-ents': { scene: 'wood', units: ['treebeard'] },
  'wisdom-of-the-istari': { scene: 'starlight', units: ['gandalf', 'alatar'] },
  'return-of-the-king': { scene: 'dawn', units: ['aragorn'] },
  'shire-folk': { scene: 'shire', units: ['sam', 'merry'] },
  'elven-kinship': { scene: 'wood', units: ['arwen', 'legolas'] },
  'sons-of-durin': { scene: 'forge', units: ['gimli', 'gloin'] },
  'men-of-the-west': { scene: 'dawn', units: ['faramir', 'boromir'] },
  eorlingas: { scene: 'plains', units: ['eowyn', 'hama'] },
  'order-of-wizards': { scene: 'starlight', units: ['saruman', 'radagast'] },
  'pits-of-isengard': { scene: 'fire', units: ['lurtz', 'ugluk'] },
  'black-gate': { scene: 'shadow', units: ['gothmog', 'mouth-of-sauron'] },
  'ringwraiths-call': { scene: 'shadow', units: ['witch-king', 'khamul'] },
};

/** What kind of Gift it is and when it acts, for the pill under its art: "Gold · At once". */
export interface GiftTag {
  readonly kind: string;
  readonly when: 'At once' | 'Every round' | 'Every fight' | 'Fight start' | 'Always';
  readonly icon: IconName;
}

/** A Gift's kind and when it acts, from its data: a crest names its trait; a Gift of several effects takes its first. */
export function giftTag(id: GiftId): GiftTag {
  const { combat, economy } = GIFTS[id];
  if (combat?.crest !== undefined) return { kind: `Crest · ${TRAITS[combat.crest].name}`, when: 'Always', icon: TRAIT_ICONS[combat.crest] };
  if (combat !== undefined) {
    const lasting = combat.stats !== undefined || combat.regenPct !== undefined || combat.damageAmpPct !== undefined || combat.damageAmpPctPerOrigin !== undefined;
    return { kind: 'Combat', when: lasting ? 'Every fight' : 'Fight start', icon: 'pvp' };
  }
  if (economy?.gold !== undefined) return { kind: 'Gold', when: 'At once', icon: 'gold' };
  if (economy?.components !== undefined || economy?.combinedItems !== undefined) return { kind: 'Items', when: 'At once', icon: 'forge' };
  if (economy?.units !== undefined) return { kind: 'Units', when: 'At once', icon: 'person' };
  if (economy?.xpPerRound !== undefined) return { kind: 'XP', when: 'Every round', icon: 'level-up' };
  if (economy?.freeRerollsPerRound !== undefined) return { kind: 'Rerolls', when: 'Every round', icon: 'reroll' };
  if (economy?.maxInterest !== undefined) return { kind: 'Interest', when: 'Every round', icon: 'coin' };
  return { kind: 'Shop', when: 'Always', icon: 'level' };
}

/** A piece of an effect's sentence: plain text, or a number to mark out. */
export interface EffectPart {
  readonly text: string;
  readonly number: boolean;
}

const NUMBER = /(\d+(?:\.\d+)?%?)/;

/** A Gift's effect, one sentence per effect, each split so its numbers can be marked out. */
export function giftEffectParts(id: GiftId): EffectPart[][] {
  return giftEffects(id).map((line) =>
    line
      .split(NUMBER)
      .filter((text) => text !== '')
      .map((text) => ({ text, number: NUMBER.test(text) && /^\d/.test(text) })),
  );
}
