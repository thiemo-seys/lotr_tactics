import { GIFTS, TRAITS, type GiftId, type UnitId } from '@lotr-tactics/sim';
import { TRAIT_ICONS, type IconName } from './icons.js';
import { giftEffects } from './gifts.js';

export type GiftScene = 'shire' | 'plains' | 'dawn' | 'wood' | 'starlight' | 'hoard' | 'forge' | 'stone' | 'fire' | 'shadow';

export interface GiftArt {
  readonly scene: GiftScene;
  readonly units: readonly UnitId[];
}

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

export interface GiftTag {
  readonly kind: string;
  readonly when: 'At once' | 'Every round' | 'Every fight' | 'Fight start' | 'Always';
  readonly icon: IconName;
}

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

export interface EffectPart {
  readonly text: string;
  readonly number: boolean;
}

const NUMBER = /(\d+(?:\.\d+)?%?)/;

export function giftEffectParts(id: GiftId): EffectPart[][] {
  return giftEffects(id).map((line) =>
    line
      .split(NUMBER)
      .filter((text) => text !== '')
      .map((text) => ({ text, number: NUMBER.test(text) && /^\d/.test(text) })),
  );
}
