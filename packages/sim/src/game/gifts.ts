import { GIFTS, GIFT_IDS, GIFT_OFFER, type GiftEconomy, type GiftId, type GiftTier } from '../data/gifts.js';
import { randomInt, type Rng } from '../rng.js';

function isCrest(id: GiftId): boolean {
  return GIFTS[id].combat?.crest !== undefined;
}

export function rollGiftOffer(tier: GiftTier, exclude: ReadonlySet<GiftId>, rng: Rng): GiftId[] {
  let left = GIFT_IDS.filter((id) => GIFTS[id].tier === tier && !exclude.has(id));
  const offer: GiftId[] = [];
  let crests = 0;
  while (offer.length < GIFT_OFFER.options && left.length > 0) {
    const gift = left[randomInt(rng, left.length)]!;
    offer.push(gift);
    if (isCrest(gift)) crests++;
    left = left.filter((id) => id !== gift && (crests < GIFT_OFFER.maxCrests || !isCrest(id)));
  }
  return offer;
}

export function giftBonus(gifts: readonly GiftId[], key: keyof Omit<GiftEconomy, 'units'>): number {
  return gifts.reduce((total, id) => total + (GIFTS[id].economy?.[key] ?? 0), 0);
}
